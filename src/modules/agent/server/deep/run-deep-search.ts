import "server-only";

import type { ZodType } from "zod";

import { moroccoDay } from "@/modules/business-profile/lib/draft-cap";
import {
  ACTIVE_DEEP_STATUSES,
  DEEP_AI_CALLS_MAX,
  DEEP_CONFIRM_DELAY_MS,
  DEEP_ERROR_KEYS,
  DEEP_LIVE_JOURNAL_MAX,
  DEEP_POLL_MS,
  DEEP_SITE_LINKS_MAX,
  type DeepErrorKey,
  type DeepFindingKey,
  type DeepPauseReason,
  type DeepStatus,
  QUOTA_KEYS,
  SCREENSHOT_MAX_BYTES,
  type VerifiedFindingKey,
} from "@/modules/deep-search/constants";
import type { DeepCurrent, DeepFinding, DeepJournalRow, DeepStep, DeepStepParams } from "@/modules/deep-search/schemas";

import { quoteAppearsIn } from "../lib/clean-text";
import { AiQuotaError } from "../lib/fallback";
import type { ModelEntry } from "../models";
import { createAllowList } from "./allow-list";
import type { BrowserDriver, DeepPage, PageLink } from "./browser";
import { BrowseBudgetError, createBrowseGenerate } from "./browse-generate";
import type { ConfirmStatus } from "./confirm-status";
import { findingDisplay, scoreFindings } from "./findings";
import { isHttpError, LINKS_INSTRUCTION, type PageState, pauseFor, SITE_PAGE_INSTRUCTION, type SitePageRead, sitePageSchema, SOCIAL_PAGE_INSTRUCTION, socialPageSchema } from "./page-check";
import { BOOKING_LINK, contactPathsOf, firstLine, firstSocialResult, PHONE_WORDS, usuallyBooks, WHATSAPP_WORDS } from "./page-text";
import { buildPlan, type PlanStep } from "./plan";
import type { AnalysisLead, BatchAnalysis, DeepStore, EvidenceToSave } from "./store";

export type DeepQueueItem = { analysisId: string; status: DeepStatus; scoreBefore: number | null; scoreNow: number | null };

// a type alias, not an interface, so it passes as run metadata json
export type DeepLive = {
  journal: DeepJournalRow[];
  findings: DeepFinding[];
  current: DeepCurrent | null;
  queue: DeepQueueItem[];
};

export interface DeepDeps {
  store: DeepStore;
  driver: BrowserDriver;
  // a second fetch of a page the browser saw fail, outside the browser
  confirmStatus: ConfirmStatus;
  chain: ModelEntry[];
  sessionSeconds: number;
  browserSecondsCap: number;
  publish?: (live: DeepLive) => Promise<void> | void;
  // must reject when the run is canceled, so a waiting loop ends and the session is released
  sleep?: (ms: number) => Promise<void>;
  isCanceled?: () => boolean;
  now?: () => Date;
  log?: (message: string, data?: Record<string, unknown>) => void;
  warn?: (message: string, data?: Record<string, unknown>) => void;
  createGenerate?: typeof createBrowseGenerate;
}

class StopAnalysis extends Error {
  constructor(
    readonly outcome: "expired" | "canceled" | "failed",
    readonly errorKey: DeepErrorKey | null = null,
  ) {
    super(outcome);
  }
}

class StepSkipped extends Error {}

const capitalize = (value: string) => value.replace(/(^|[\s-])\p{L}/gu, (letter) => letter.toUpperCase());
const cityOf = (cityKey: string | null) => (cityKey ? capitalize(cityKey.replace(/_/g, " ")) : null);
const hostOf = (url: string) => {
  try {
    return new URL(url).hostname.replace(/^www\./, "");
  } catch {
    return url.slice(0, 80);
  }
};
const pathOf = (url: string) => {
  try {
    return new URL(url).pathname.slice(0, 80);
  } catch {
    return "";
  }
};

// what the model read on a page: a journal note to check by hand, never a finding
const PROBLEM_NOTES = {
  not_found: "pageLooksMissing",
  server_error: "pageLooksMissing",
  empty: "pageLooksEmpty",
  form_error: "formLooksBroken",
  phone_only_booking: "phoneOnlyBooking",
} as const satisfies Record<Exclude<SitePageRead["problem"], "none">, string>;

const brokenKey = (url: string, label: string, kind?: SitePageRead["kind"]): VerifiedFindingKey =>
  BOOKING_LINK.test(`${url} ${label}`) || kind === "booking" ? "booking_broken" : "link_broken";

const isAiStop = (error: unknown) => error instanceof BrowseBudgetError || error instanceof AiQuotaError;

export const runDeepSearch = async ({ batchId, userId }: { batchId: string; userId: string }, deps: DeepDeps) => {
  const { store, driver } = deps;
  const now = deps.now ?? (() => new Date());
  const log = deps.log ?? (() => {});
  const warn = deps.warn ?? log;
  const sleep = deps.sleep ?? ((ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms)));
  const isCanceled = deps.isCanceled ?? (() => false);
  const createGenerate = deps.createGenerate ?? createBrowseGenerate;

  const analyses = await store.loadBatch(batchId, userId);
  const journals = new Map<string, DeepStep[]>();
  const findings: DeepFinding[] = [];
  const queue = new Map<string, DeepQueueItem>(analyses.map((row) => [row.id, { analysisId: row.id, status: row.status, scoreBefore: null, scoreNow: null }]));
  let current: DeepCurrent | null = null;

  const publish = async () => {
    const journal = analyses.flatMap((row) => (journals.get(row.id) ?? []).map((step) => ({ ...step, analysisId: row.id })));
    await deps.publish?.({ journal: journal.slice(-DEEP_LIVE_JOURNAL_MAX), findings: [...findings], current, queue: [...queue.values()] });
  };

  const outcomes: { analysisId: string; status: DeepStatus }[] = [];
  for (const analysis of analyses) {
    if (analysis.status !== "queued") continue;
    if (isCanceled()) break;
    const status = await runOne(analysis);
    outcomes.push({ analysisId: analysis.id, status });
  }
  current = null;
  await publish();
  return { outcomes };

  async function runOne(analysis: BatchAnalysis): Promise<DeepStatus> {
    const id = analysis.id;
    const claimDay = moroccoDay(analysis.createdAt);
    const item = queue.get(id)!;
    const setItem = (patch: Partial<DeepQueueItem>) => Object.assign(item, patch);

    const giveBack = () => store.releaseQuota(QUOTA_KEYS.deepSearch, claimDay).catch((error) => warn("deep search unit not given back", { id, error: String(error) }));
    const failEarly = async (errorKey: DeepErrorKey) => {
      await store.update(id, userId, { status: "failed", errorKey, countsTowardCap: false, endedAt: now() });
      await giveBack();
      setItem({ status: "failed" });
      await publish();
      return "failed" as const;
    };

    const lead = await store.loadLead(analysis.leadId, userId);
    if (!lead) return failEarly(DEEP_ERROR_KEYS.failed);
    setItem({ scoreBefore: lead.score, scoreNow: lead.score });

    // the month's browser budget is taken before the session opens, and settled to the real seconds after
    const claimed = deps.sessionSeconds;
    const secondsDay = moroccoDay(now());
    if (!(await store.claimQuota(QUOTA_KEYS.browserSeconds, { amount: claimed, monthlyCap: deps.browserSecondsCap }))) {
      log("month browser budget reached", { id });
      return failEarly(DEEP_ERROR_KEYS.monthBudget);
    }

    const generate = createGenerate({ chain: deps.chain, maxRequests: DEEP_AI_CALLS_MAX });
    let sessionId: string | null = null;
    let startedAt: Date | null = null;
    let deadline = Number.POSITIVE_INFINITY;
    let detach: (() => Promise<void>) | null = null;
    let page: DeepPage | null = null;
    let outcome: DeepStatus = "done";
    let errorKey: DeepErrorKey | null = null;
    let pagesVisited = 0;
    let hasBookingPath = false;
    const texts = new Map<string, string>();
    const allLinks: PageLink[] = [];
    const findingKeys: DeepFindingKey[] = [];
    const evidence: EvidenceToSave[] = [];
    let screenshotTaken = false;
    const before = Object.fromEntries(lead.signals.map((signal) => [signal.kind, signal.points]));
    const allow = createAllowList({ website: lead.website });

    const at = () => (startedAt ? Math.max(0, Math.round((now().getTime() - startedAt.getTime()) / 1000)) : 0);
    const journal = async (kind: DeepStep["kind"], messageKey: string, params: DeepStepParams = {}, url?: string) => {
      const steps = await store.appendStep(id, userId, { at: at(), kind, messageKey, params, ...(url ? { url: url.slice(0, 500) } : {}) });
      journals.set(id, steps);
      await publish();
    };
    const setCurrent = async (patch: Partial<DeepCurrent>) => {
      current = { analysisId: id, startedAt: startedAt?.toISOString() ?? null, control: "agent", pauseReason: null, ...current, ...patch };
      await publish();
    };

    const checkTime = () => {
      if (now().getTime() >= deadline) throw new StopAnalysis("expired");
      if (isCanceled()) throw new StopAnalysis("canceled");
    };

    // the user holds the browser: poll the row every 2 s with a plain timer, never a Trigger.dev wait,
    // which would checkpoint the task and drop the browser connection
    const waitForUser = async (reason: DeepPauseReason | null): Promise<"resume" | "skip"> => {
      if (reason) {
        await store.update(id, userId, { status: "waiting_user", control: "user", pauseReason: reason });
        await journal("pause", reason);
      }
      setItem({ status: "waiting_user" });
      await setCurrent({ control: "user", pauseReason: reason ?? "user" });
      for (;;) {
        checkTime();
        await sleep(DEEP_POLL_MS);
        checkTime();
        const state = await store.readControl(id, userId);
        if (!state || !ACTIVE_DEEP_STATUSES.includes(state.status)) throw new StopAnalysis("canceled");
        if (state.steps.length !== (journals.get(id)?.length ?? 0)) {
          journals.set(id, state.steps);
          await publish();
        }
        if (state.skipRequested) {
          await store.update(id, userId, { skipRequested: false, control: "agent", status: "running", pauseReason: null });
          setItem({ status: "running" });
          await setCurrent({ control: "agent", pauseReason: null });
          return "skip";
        }
        if (state.control === "agent") {
          setItem({ status: "running" });
          await setCurrent({ control: "agent", pauseReason: null });
          return "resume";
        }
      }
    };

    // between two actions: the user may have taken over, asked to skip, or stopped the batch
    const checkpoint = async () => {
      checkTime();
      const state = await store.readControl(id, userId);
      if (!state || !ACTIVE_DEEP_STATUSES.includes(state.status)) throw new StopAnalysis("canceled");
      if (state.steps.length !== (journals.get(id)?.length ?? 0)) journals.set(id, state.steps);
      if (state.skipRequested) {
        await store.update(id, userId, { skipRequested: false });
        throw new StepSkipped();
      }
      if (state.control === "user" && (await waitForUser(null)) === "skip") throw new StepSkipped();
    };

    const visit = async (url: string, messageKey: string, params: DeepStepParams, fallbackUrl?: string) => {
      if (!allow.allows(url)) {
        await journal("skip", "offList", { host: hostOf(url) });
        return null;
      }
      await checkpoint();
      await journal("navigate", messageKey, params, url);
      let response: { status: number | null };
      try {
        response = await page!.goto(url);
      } catch (error) {
        // the page didn't load at all (not an http status): one more try over http, a navigation detail only
        if (!fallbackUrl || !allow.allows(fallbackUrl)) throw error;
        log("navigation failed, trying the fallback", { id, error: String(error) });
        await journal("navigate", messageKey, params, fallbackUrl);
        response = await page!.goto(fallbackUrl);
      }
      const loadedAt = now().getTime();
      pagesVisited++;
      const landed = await page!.url();
      // a redirect is checked like the first url: off the list, the page is left unread
      if (!allow.allows(landed)) {
        await journal("skip", "redirectOffList", { host: hostOf(landed) });
        await page!.goBack().catch(() => undefined);
        return null;
      }
      const text = await page!.text();
      const links = await page!.links();
      texts.set(landed, text);
      allLinks.push(...links);
      return { url: landed, status: response.status, text, links, loadedAt };
    };

    // the user's take-over may have moved the browser: the page is read again from where it is now
    const rereadCurrent = async () => {
      const landed = await page!.url();
      if (!allow.allows(landed)) {
        await journal("skip", "redirectOffList", { host: hostOf(landed) });
        throw new StepSkipped();
      }
      texts.set(landed, await page!.text());
      allLinks.push(...(await page!.links()));
      return landed;
    };

    const readPage = async <T extends { state: PageState }>(instruction: string, schema: ZodType<T>): Promise<T> => {
      for (let attempt = 0; attempt < 3; attempt++) {
        await checkpoint();
        const read = await page!.extract(instruction, schema);
        const reason = pauseFor(read.state);
        if (!reason) return read;
        if ((await waitForUser(reason)) === "skip") {
          await journal("skip", "skipped");
          throw new StepSkipped();
        }
        await journal("handback", "resumeHere");
        await rereadCurrent();
      }
      throw new StepSkipped();
    };

    const addFinding = async (key: VerifiedFindingKey, pageUrl: string, quote: string | null, highlight: string | null = null) => {
      if (findingKeys.includes(key)) return;
      const text = texts.get(pageUrl) ?? "";
      // the model's quote only if it is really on the page; else a line cut from the page itself
      const excerpt = quote && quoteAppearsIn(quote, text) ? quote : text ? firstLine(text) : null;
      if (!excerpt) return;
      findingKeys.push(key);
      let screenshot: Buffer | null = null;
      if (!screenshotTaken && (await page!.url().catch(() => "")) === pageUrl) {
        screenshotTaken = true;
        const shot = await page!.screenshot().catch(() => null);
        screenshot = shot && shot.byteLength <= SCREENSHOT_MAX_BYTES ? shot : null;
      }
      evidence.push({ key, url: pageUrl, excerpt, highlight, screenshot });
      const scored = scoreFindings(lead.signals, findingKeys.map((found) => ({ key: found })), lead.wantedSignals);
      const display = findingDisplay(key, scored, before);
      findings.push({ analysisId: id, key, ...display });
      setItem({ scoreNow: lead.fitScore + scored.needAfter });
      await journal("finding", key, { points: display.points, counted: display.counted }, pageUrl);
    };

    // a model reading: never touches findingKeys, evidence or the score
    const note = (messageKey: string, params: DeepStepParams = {}, url?: string) => journal("check", messageKey, { ...params, toVerify: true }, url);

    // returns whether the model saw a problem, written as a note
    const siteProblem = async (read: SitePageRead, pageUrl: string) => {
      hasBookingPath ||= read.hasBookingPath;
      if (read.problem === "none") return false;
      await note(PROBLEM_NOTES[read.problem], {}, pageUrl);
      return true;
    };

    type Visited = NonNullable<Awaited<ReturnType<typeof visit>>>;
    // a 4xx or 5xx in the browser is a finding only if a fetch outside the browser, a few seconds later, fails too
    const confirmBroken = async (visited: Visited, key: VerifiedFindingKey, pageLabel: string) => {
      const wait = DEEP_CONFIRM_DELAY_MS - (now().getTime() - visited.loadedAt);
      if (wait > 0) await sleep(wait);
      const confirmed = await deps.confirmStatus(visited.url).catch(() => "unchecked" as const);
      if (confirmed === "error") return addFinding(key, visited.url, null);
      await journal("check", confirmed === "ok" ? "errorPassed" : "errorUnchecked", { page: pageLabel, status: visited.status }, visited.url);
    };

    const runStep = async (step: PlanStep) => {
      switch (step.action) {
        case "open_home": {
          const visited = await visit(step.url, "openSite", { host: hostOf(step.url) }, step.fallbackUrl);
          if (!visited) return;
          // HTTPS is the quick search's to judge; a home page it saw up counts as broken only if both checks fail now
          if (isHttpError(visited.status)) return confirmBroken(visited, "link_broken", hostOf(visited.url));
          const read = await readPage(SITE_PAGE_INSTRUCTION, sitePageSchema);
          if (!(await siteProblem(read, visited.url))) await journal("check", "siteRead", { problem: "none" });
          return;
        }
        case "follow_links": {
          if (texts.size === 0) return;
          await checkpoint();
          const candidates = (await page!.observe(LINKS_INSTRUCTION)).slice(0, DEEP_SITE_LINKS_MAX * 2);
          // every href is read on the home page before leaving it; the model only pointed at elements
          const targets: { href: string; label: string }[] = [];
          for (const candidate of candidates) {
            const href = await page!.hrefOf(candidate.selector).catch(() => null);
            if (!href || href.startsWith("tel:") || href.startsWith("mailto:") || targets.some((target) => target.href === href) || texts.has(href)) continue;
            targets.push({ href, label: candidate.description.slice(0, 60) });
            if (targets.length >= DEEP_SITE_LINKS_MAX) break;
          }
          for (const target of targets) {
            try {
              const visited = await visit(target.href, "openLink", { label: target.label, path: pathOf(target.href) });
              if (!visited) continue;
              if (isHttpError(visited.status)) {
                await confirmBroken(visited, brokenKey(target.href, target.label), pathOf(visited.url));
                continue;
              }
              const read = await readPage(SITE_PAGE_INSTRUCTION, sitePageSchema);
              await siteProblem(read, visited.url);
            } catch (error) {
              if (!(error instanceof StepSkipped)) throw error;
            }
          }
          return;
        }
        case "contact_paths": {
          await checkpoint();
          if (texts.size === 0) {
            await journal("check", "contactListing", { phones: lead.phones.length, socials: lead.socialLinks.length });
            return;
          }
          const paths = contactPathsOf(allLinks);
          await journal("check", "contactPaths", { phone: paths.phone, whatsapp: paths.whatsapp, email: paths.email });
          const pageWith = (pattern: RegExp) => [...texts].find(([, text]) => pattern.test(text));
          // an absence on the few pages read: notes, never findings
          if (paths.whatsapp && !paths.phone && !paths.email) {
            const found = pageWith(WHATSAPP_WORDS);
            if (found) await note("whatsappOnly", {}, found[0]);
          }
          if (!hasBookingPath && usuallyBooks(lead.category)) {
            const found = pageWith(PHONE_WORDS);
            if (found && paths.phone) await note("phoneOnlyBooking", {}, found[0]);
            else await note("noBookingSeen", { count: texts.size });
          }
          return;
        }
        case "search_social": {
          allow.openSearch();
          const visited = await visit(step.url, "searchSocial", { query: step.query.slice(0, 120) });
          if (!visited) return;
          const found = firstSocialResult(visited.links);
          if (!found) {
            await journal("check", "socialNotFound");
            return;
          }
          return openSocial(found);
        }
        case "open_social":
          return openSocial(step.url);
        case "summarize":
          return;
      }
    };

    const openSocial = async (url: string) => {
      if (!allow.chooseSocial(url)) {
        await journal("skip", "offList", { host: hostOf(url) });
        return;
      }
      const target = allow.socialUrl!;
      const visited = await visit(target, "openSocial", { network: hostOf(target).split(".")[0] ?? "" });
      if (!visited) return;
      const read = await readPage(SOCIAL_PAGE_INSTRUCTION, socialPageSchema);
      // the take-over may have moved the page: the date is checked against what is shown now
      const shown = texts.get(await page!.url().catch(() => visited.url)) ?? visited.text;
      const lastPost = read.lastPostDate && quoteAppearsIn(read.lastPostDate, shown) ? read.lastPostDate.slice(0, 40) : null;
      await note("socialRead", { activity: read.activity, followers: read.followers, lastPost }, visited.url);
      if (!lead.domain && !read.showsWebsite) await note("socialNoWebsite", {}, visited.url);
    };

    try {
      try {
        sessionId = (await driver.createSession(deps.sessionSeconds)).id;
      } catch (error) {
        warn("browser session not created", { id, error: String(error) });
        throw new StopAnalysis("failed", DEEP_ERROR_KEYS.browserUnavailable);
      }
      startedAt = now();
      deadline = startedAt.getTime() + deps.sessionSeconds * 1000;
      const running = await store.update(id, userId, { status: "running", control: "agent", pauseReason: null, browserbaseSessionId: sessionId, startedAt, scoreBefore: lead.score });
      if (!running) throw new StopAnalysis("canceled");
      setItem({ status: "running" });
      current = null;
      await setCurrent({ startedAt: startedAt.toISOString() });
      try {
        const attached = await driver.attach(sessionId, generate.browseGenerate);
        page = attached.page;
        detach = attached.detach;
      } catch (error) {
        warn("stagehand not attached", { id, error: String(error) });
        throw new StopAnalysis("failed", DEEP_ERROR_KEYS.browserUnavailable);
      }

      for (const step of buildPlan({ ...lead, city: cityOf(lead.cityKey) })) {
        try {
          await runStep(step);
        } catch (error) {
          if (error instanceof StopAnalysis) throw error;
          if (error instanceof StepSkipped) continue;
          if (isAiStop(error)) {
            await journal("error", "aiBudget");
            break;
          }
          if (now().getTime() >= deadline - 5000) throw new StopAnalysis("expired");
          if (isCanceled()) throw new StopAnalysis("canceled");
          warn("deep search step failed", { id, step: step.action, error: String(error) });
          await journal("error", "stepError", { step: step.phase });
        }
      }
    } catch (error) {
      if (error instanceof StopAnalysis) {
        outcome = error.outcome;
        errorKey = error.errorKey;
      } else if (isCanceled()) outcome = "canceled";
      else if (now().getTime() >= deadline - 5000) outcome = "expired";
      else {
        warn("deep search failed", { id, error: String(error) });
        outcome = "failed";
        errorKey = DEEP_ERROR_KEYS.failed;
      }
    } finally {
      // always: the browser is released and its seconds counted, whatever happened above
      if (detach) await detach().catch(() => undefined);
      if (sessionId) await driver.release(sessionId).catch((error) => warn("session release failed", { id, error: String(error) }));
    }

    const elapsed = startedAt ? Math.round((now().getTime() - startedAt.getTime()) / 1000) : 0;
    const measured = sessionId ? await driver.usedSeconds(sessionId).catch(() => null) : null;
    const browserSeconds = Math.min(measured ?? elapsed, deps.sessionSeconds + 60);
    if (browserSeconds < claimed) await store.releaseQuota(QUOTA_KEYS.browserSeconds, secondsDay, claimed - browserSeconds).catch(() => undefined);
    else if (browserSeconds > claimed) await store.addQuota(QUOTA_KEYS.browserSeconds, secondsDay, browserSeconds - claimed).catch(() => undefined);

    const technical = outcome === "failed";
    if (technical) await giveBack();
    if (outcome === "expired") await journal("error", "expired").catch(() => undefined);

    // what was found stays, even when the session ran out or the user stopped
    let scoreAfter = lead.score;
    if (findingKeys.length > 0) {
      try {
        const scored = scoreFindings(lead.signals, findingKeys.map((key) => ({ key })), lead.wantedSignals);
        ({ scoreAfter } = await store.saveResult({ userId, analysisId: id, lead, scored, findingKeys, evidence }));
      } catch (error) {
        warn("deep search findings not saved", { id, error: String(error) });
      }
    }
    if (outcome === "done") await journal("check", "summary", { before: lead.score, after: scoreAfter }).catch(() => undefined);

    const final = {
      browserSeconds,
      pagesVisited,
      aiRequests: generate.requests(),
      endedAt: now(),
      scoreAfter,
      control: "agent" as const,
      pauseReason: null,
    };
    const written = await store.update(id, userId, { ...final, status: outcome, errorKey, countsTowardCap: !technical });
    // a batch the user stopped is already «canceled»: only its usage is written
    if (!written) await store.recordUsage(id, userId, final);
    setItem({ status: written ? outcome : "canceled", scoreNow: scoreAfter });
    current = null;
    await publish();
    log("deep analysis ended", { id, outcome, browserSeconds, pagesVisited, findings: findingKeys.length });
    return written ? outcome : "canceled";
  }
};

export type RunDeepSearchResult = Awaited<ReturnType<typeof runDeepSearch>>;
export type { AnalysisLead };
