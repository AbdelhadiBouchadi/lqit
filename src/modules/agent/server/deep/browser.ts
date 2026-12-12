import "server-only";

import Browserbase, { toFile } from "@browserbasehq/sdk";
import { browserbase, type ClientLLM, getExtensionArchive, type Page, Stagehand } from "@browserbasehq/stagehand";
import type { z } from "zod";

import { DEEP_VIEWPORT, SCREENSHOT_QUALITY } from "@/modules/deep-search/constants";

const PAGE_TEXT_MAX = 20_000;
const NAVIGATION_TIMEOUT_MS = 20_000;

export interface PageLink {
  href: string;
  text: string;
}

// what an analysis does with a page; the task test fakes exactly this
export interface DeepPage {
  goto: (url: string) => Promise<{ status: number | null }>;
  goBack: () => Promise<void>;
  url: () => Promise<string>;
  text: () => Promise<string>;
  links: () => Promise<PageLink[]>;
  screenshot: () => Promise<Buffer>;
  observe: (instruction: string) => Promise<{ selector: string; description: string }[]>;
  hrefOf: (selector: string) => Promise<string | null>;
  extract: <T>(instruction: string, schema: z.ZodType<T>) => Promise<T>;
}

export interface BrowserDriver {
  createSession: (seconds: number) => Promise<{ id: string }>;
  attach: (sessionId: string, generate: ClientLLM["generate"]) => Promise<{ page: DeepPage; detach: () => Promise<void> }>;
  release: (sessionId: string) => Promise<void>;
  // seconds the session ran as Browserbase counts them, when it says
  usedSeconds: (sessionId: string) => Promise<number | null>;
  // deletes the uploaded Stagehand extension, once; nothing to do when none was uploaded
  cleanup: () => Promise<void>;
}

type BrowserbaseClient = Pick<Browserbase, "sessions" | "extensions">;

interface DriverOptions {
  apiKey: string;
  projectId?: string;
  client?: BrowserbaseClient;
  archive?: () => Promise<Uint8Array>;
  onExtensionUploaded?: (extensionId: string) => void;
}

// runs in the page: reads the link an observed element points to, so our code navigates, not the model
const readHref = (selector: string) => {
  const node = selector.startsWith("xpath=")
    ? document.evaluate(selector.slice(6), document, null, XPathResult.FIRST_ORDERED_NODE_TYPE, null).singleNodeValue
    : document.querySelector(selector.replace(/^css=/, ""));
  const anchor = node instanceof Element ? node.closest("a") : null;
  return anchor ? anchor.href : null;
};

const readLinks = () =>
  Array.from(document.querySelectorAll("a[href]"))
    .slice(0, 300)
    .map((anchor) => ({ href: (anchor as HTMLAnchorElement).href, text: (anchor.textContent ?? "").trim().slice(0, 120) }));

const wrapPage = (page: Page, stagehand: Stagehand): DeepPage => ({
  goto: async (url) => {
    const response = await page.goto(url, { waitUntil: "domcontentloaded", timeout: NAVIGATION_TIMEOUT_MS });
    return { status: response ? response.status() : null };
  },
  goBack: async () => {
    await page.goBack({ waitUntil: "domcontentloaded", timeout: NAVIGATION_TIMEOUT_MS });
  },
  url: () => page.url(),
  text: async () => String((await page.evaluate(() => document.body?.innerText ?? "")) ?? "").slice(0, PAGE_TEXT_MAX),
  links: async () => (await page.evaluate(readLinks)) ?? [],
  screenshot: async () => Buffer.from(await page.screenshot({ type: "jpeg", quality: SCREENSHOT_QUALITY })),
  observe: async (instruction) => {
    const result = await stagehand.observe(instruction, { page });
    return result.data.map(({ selector, description }) => ({ selector, description }));
  },
  hrefOf: async (selector) => {
    // the cobalt outline the user sees in the live view; cosmetic, so a failure is ignored
    await page.locator(selector).highlight().catch(() => undefined);
    return (await page.evaluate(readHref, selector)) ?? null;
  },
  extract: async (instruction, schema) => {
    // Stagehand pins its own zod patch release; it reads our schema by shape, so only the types differ
    const result = await stagehand.extract(instruction, schema as never, { page });
    return schema.parse(result.data);
  },
});

export const createBrowserDriver = ({
  apiKey,
  projectId,
  client = new Browserbase({ apiKey }),
  archive = getExtensionArchive,
  onExtensionUploaded,
}: DriverOptions): BrowserDriver => {
  let extension: Promise<string> | null = null;
  let uploadedId: string | null = null;
  let cleaned = false;

  // Stagehand 4 refuses a browser that was created without its extension inside
  const extensionId = () => {
    extension ??= (async () => {
      const { id } = await client.extensions.create({ file: await toFile(await archive(), "stagehand-extension.zip") });
      uploadedId = id;
      onExtensionUploaded?.(id);
      return id;
    })().catch((error: unknown) => {
      extension = null;
      throw error;
    });
    return extension;
  };

  return {
    createSession: async (seconds) => {
      const uploaded = await extensionId();
      // our own session, so our timeout bounds it even if the task crashes; no proxies, no keepAlive
      const session = await client.sessions.create({
        ...(projectId ? { projectId } : {}),
        extensionId: uploaded,
        api_timeout: seconds,
        keepAlive: false,
        browserSettings: { viewport: { ...DEEP_VIEWPORT } },
      });
      return { id: session.id };
    },
    attach: async (sessionId, generate) => {
      // no extensionId here: connect ignores it and finds the extension already in the browser
      const browser = await browserbase.connect({ apiKey, sessionId });
      // never without our generate: without it Stagehand routes through the paid Model Gateway
      // cache off: every page is new to us, and a cached reading could stand in for the live page
      const stagehand = await Stagehand.create({ browser, model: { generate }, cache: false, logging: { level: "warn" } });
      const page = (await browser.context.activePage()) ?? (await browser.context.newPage());
      return {
        page: wrapPage(page, stagehand),
        detach: async () => {
          await stagehand.close().catch(() => undefined);
          await browser.disconnect().catch(() => undefined);
        },
      };
    },
    release: async (sessionId) => {
      await client.sessions.update(sessionId, { status: "REQUEST_RELEASE", ...(projectId ? { projectId } : {}) });
    },
    usedSeconds: async (sessionId) => {
      const session = await client.sessions.retrieve(sessionId);
      if (!session.startedAt || !session.endedAt) return null;
      return Math.max(0, Math.round((Date.parse(session.endedAt) - Date.parse(session.startedAt)) / 1000));
    },
    cleanup: async () => {
      if (!uploadedId || cleaned) return;
      await client.extensions.delete(uploadedId);
      cleaned = true;
    },
  };
};
