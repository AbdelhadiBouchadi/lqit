import "server-only";

import Browserbase, { toFile } from "@browserbasehq/sdk";
import { browserbase, type ClientLLM, getExtensionArchive, type Page, Stagehand } from "@browserbasehq/stagehand";
import type { z } from "zod";

import { DEEP_VIEWPORT, SCREENSHOT_QUALITY } from "@/modules/deep-search/constants";

import { withTimeout } from "./with-timeout";
import { splitDeepXPath, type XPathHop } from "./xpath-hops";

const PAGE_TEXT_MAX = 20_000;
const NAVIGATION_TIMEOUT_MS = 20_000;
const CLOSE_TIMEOUT_MS = 5_000;

// reached is false when the element sits behind a frame or shadow root the page won't let us into
export interface HrefRead {
  href: string | null;
  reached: boolean;
}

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
  hrefOf: (selector: string) => Promise<HrefRead>;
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

// runs in the page: reads the link an observed element points to, so our code navigates, not the model.
// nodeType, not instanceof: a node inside an iframe belongs to that frame's own Element class
const readHref = (target: { css: string } | { hops: XPathHop[] }): HrefRead => {
  const anchorOf = (node: Node | null): HrefRead => {
    const element = node && node.nodeType === 1 ? (node as Element) : null;
    const anchor = element?.closest("a");
    return { href: anchor ? (anchor as HTMLAnchorElement).href : null, reached: true };
  };
  if ("css" in target) return anchorOf(document.querySelector(target.css));
  // a shadow root has no evaluate: its steps are walked by tag name and position
  const walk = (root: Node, path: string): Node | null => {
    if (root.nodeType === 9) {
      const doc = root as Document;
      return doc.evaluate(path, doc, null, XPathResult.FIRST_ORDERED_NODE_TYPE, null).singleNodeValue;
    }
    let node: Node | null = root;
    for (const step of path.split("/").filter(Boolean)) {
      const match = /^([a-z][\w-]*)\[(\d+)\]$/i.exec(step);
      if (!match || !node) return null;
      const name = match[1]!.toLowerCase();
      node = Array.from(node.childNodes).filter((child) => child.nodeType === 1 && (child as Element).localName === name)[Number(match[2]) - 1] ?? null;
    }
    return node;
  };
  let root: Node = document;
  for (const hop of target.hops) {
    const node = walk(root, hop.path);
    if (!hop.enter) return anchorOf(node);
    if (!node || node.nodeType !== 1) return { href: null, reached: true };
    // a cross-origin frame or a closed shadow root: the element is there, but out of our reach
    const next: Node | null = hop.enter === "frame" ? (node as HTMLIFrameElement).contentDocument : (node as Element).shadowRoot;
    if (!next) return { href: null, reached: false };
    root = next;
  }
  return { href: null, reached: true };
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
    const target = selector.startsWith("xpath=") || selector.startsWith("/") ? { hops: splitDeepXPath(selector) } : { css: selector.replace(/^css=/, "") };
    return (await page.evaluate(readHref, target)) ?? { href: null, reached: true };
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
      let stagehand: Stagehand | null = null;
      const close = async () => {
        if (stagehand) await withTimeout(stagehand.close(), CLOSE_TIMEOUT_MS).catch(() => undefined);
        await withTimeout(browser.disconnect(), CLOSE_TIMEOUT_MS).catch(() => undefined);
      };
      try {
        // never without our generate: without it Stagehand routes through the paid Model Gateway
        // cache off: every page is new to us, and a cached reading could stand in for the live page
        stagehand = await Stagehand.create({ browser, model: { generate }, cache: false, logging: { level: "warn" } });
        const page = (await browser.context.activePage()) ?? (await browser.context.newPage());
        return { page: wrapPage(page, stagehand), detach: close };
      } catch (error) {
        await close();
        throw error;
      }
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
