import { afterEach, describe, expect, it, vi } from "vitest";
import type { z } from "zod";

import { moroccoDay } from "@/modules/business-profile/lib/draft-cap";

import type { DeepStatus } from "@/modules/deep-search/constants";
import type { DeepCurrent, DeepStep } from "@/modules/deep-search/schemas";

import type { BrowserDriver, DeepPage, PageLink } from "./browser";
import type { ConfirmedStatus } from "./confirm-status";
import type { SitePageRead, SocialPageRead } from "./page-check";
import { SOCIAL_PAGE_INSTRUCTION } from "./page-check";
import type { AnalysisLead, AnalysisPatch, BatchAnalysis, ControlState, DeepStore } from "./store";

vi.mock("@/database", () => ({ db: {} }));

const { runDeepSearch } = await import("./run-deep-search");
type Deps = Parameters<typeof runDeepSearch>[1];

const SITE = "https://brasserie-lamia.ma";
const OK_SITE: SitePageRead = { state: "ok", kind: "home", problem: "none", hasBookingPath: true, excerpt: "" };
const OK_SOCIAL: SocialPageRead = { state: "ok", activity: "active", lastPostDate: "3 déc.", followers: 1200, showsWebsite: true, excerpt: "" };

interface FakePage {
  status?: number;
  text?: string;
  links?: PageLink[];
  // one read per call; the last one repeats
  reads?: (SitePageRead | SocialPageRead)[];
}

const lead = (id: string, overrides: Partial<AnalysisLead> = {}): AnalysisLead => ({
  id,
  companyName: `Lead ${id}`,
  category: "restaurant",
  website: `${SITE}/`,
  domain: "brasserie-lamia.ma",
  socialLinks: [{ kind: "instagram", url: "https://www.instagram.com/lamia" }],
  phones: [],
  cityKey: "casablanca",
  fitScore: 36,
  needScore: 20,
  score: 56,
  wantedSignals: ["website_broken", "website_slow", "website_no_https", "social_only"],
  signals: [{ id: "sig1", kind: "website_slow", params: { lcpMs: 6800, source: "psi" }, points: 20 }],
  ...overrides,
});

const fakeBrowser = (pages: Record<string, FakePage>, options: { onGoto?: (url: string) => void } = {}) => {
  let current = "about:blank";
  const readCount = new Map<string, number>();
  const page: DeepPage = {
    goto: async (url) => {
      options.onGoto?.(url);
      current = url;
      return { status: pages[url]?.status ?? 200 };
    },
    goBack: async () => undefined,
    url: async () => current,
    text: async () => pages[current]?.text ?? "Bienvenue à la brasserie. Réservez votre table en ligne.",
    links: async () => pages[current]?.links ?? [],
    screenshot: async () => Buffer.from("jpeg"),
    observe: async () => [{ selector: `${SITE}/reservation`, description: "Réservation" }],
    // the fake's selectors are already hrefs
    hrefOf: async (selector) => ({ href: selector, reached: true }),
    extract: async <T,>(instruction: string, schema: z.ZodType<T>) => {
      const reads = pages[current]?.reads ?? [instruction === SOCIAL_PAGE_INSTRUCTION ? OK_SOCIAL : OK_SITE];
      const index = readCount.get(current) ?? 0;
      readCount.set(current, index + 1);
      return schema.parse(reads[Math.min(index, reads.length - 1)]);
    },
  };
  const driver = {
    createSession: vi.fn(async () => ({ id: `session-${driverCalls.created++}` })),
    attach: vi.fn(async () => ({ page, detach: async () => undefined })),
    release: vi.fn(async () => undefined),
    usedSeconds: vi.fn(async () => 120),
    cleanup: vi.fn(async () => undefined),
  } satisfies BrowserDriver;
  const driverCalls = { created: 0 };
  // the user moving the browser during a take-over
  const moveTo = (url: string) => {
    current = url;
  };
  return { page, driver, moveTo };
};

interface Row extends BatchAnalysis {
  patches: AnalysisPatch[];
  steps: DeepStep[];
  control: ControlState["control"];
  pauseReason: ControlState["pauseReason"];
  skipRequested: boolean;
}

const fakeStore = (
  leads: AnalysisLead[],
  options: { onPoll?: (row: Row, polls: number) => void; browserBudget?: boolean; onLoadLead?: (row: Row) => void } = {},
) => {
  const rows: Row[] = leads.map((item, position) => ({
    id: `a${position}`,
    leadId: item.id,
    position,
    status: "queued",
    patches: [],
    steps: [],
    control: "agent",
    pauseReason: null,
    skipRequested: false,
  }));
  // refunded: deep search units given back by a failed row, one per row that moved
  const quota = { claimed: [] as number[], claimedAt: [] as Date[], released: [] as { key: string; amount: number }[], releasedDays: [] as string[], added: [] as number[], refunded: 0 };
  const saved: Parameters<DeepStore["saveResult"]>[0][] = [];
  let polls = 0;
  const active = (status: DeepStatus) => status === "queued" || status === "running" || status === "waiting_user";
  const store: DeepStore = {
    loadBatch: async () => rows.map(({ id, leadId, position, status }) => ({ id, leadId, position, status })),
    loadLead: async (leadId) => {
      const row = rows.find((item) => item.leadId === leadId);
      if (row) options.onLoadLead?.(row);
      return leads.find((item) => item.id === leadId && row?.status !== "canceled") ?? null;
    },
    update: async (id, _userId, patch) => {
      const row = rows.find((item) => item.id === id)!;
      if (!active(row.status)) return false;
      row.patches.push(patch);
      if (patch.status) row.status = patch.status;
      if (patch.control) row.control = patch.control;
      if (patch.pauseReason !== undefined) row.pauseReason = patch.pauseReason;
      if (patch.skipRequested !== undefined) row.skipRequested = patch.skipRequested;
      return true;
    },
    fail: async (id, _userId, patch) => {
      const row = rows.find((item) => item.id === id)!;
      if (!active(row.status)) return false;
      row.patches.push({ ...patch, status: "failed", countsTowardCap: false });
      row.status = "failed";
      quota.refunded++;
      return true;
    },
    recordUsage: async (id, _userId, usage) => {
      rows.find((item) => item.id === id)!.patches.push(usage);
    },
    appendStep: async (id, _userId, step) => {
      const row = rows.find((item) => item.id === id)!;
      row.steps.push(step);
      return [...row.steps];
    },
    readControl: async (id) => {
      const row = rows.find((item) => item.id === id)!;
      if (row.status === "waiting_user") options.onPoll?.(row, ++polls);
      return { status: row.status, control: row.control, pauseReason: row.pauseReason, skipRequested: row.skipRequested, steps: [...row.steps] };
    },
    saveResult: async (input) => {
      saved.push(input);
      return { scoreAfter: input.lead.fitScore + input.scored.needAfter };
    },
    claimQuota: async (_key, caps, at) => {
      if (options.browserBudget === false) return false;
      quota.claimed.push(caps.amount ?? 1);
      quota.claimedAt.push(at);
      return true;
    },
    releaseQuota: async (key, day, amount = 1) => {
      quota.released.push({ key, amount });
      quota.releasedDays.push(day);
    },
    addQuota: async (_key, _day, amount) => {
      quota.added.push(amount);
    },
  };
  return { store, rows, quota, saved };
};

const setup = (
  leads: AnalysisLead[],
  pages: Record<string, FakePage> = {},
  storeOptions: Parameters<typeof fakeStore>[1] = {},
  confirmed: ConfirmedStatus = "error",
) => {
  const visited: string[] = [];
  const browser = fakeBrowser(pages, { onGoto: (url) => visited.push(url) });
  const fake = fakeStore(leads, storeOptions);
  let clock = new Date("2026-12-12T10:00:00Z").getTime();
  const confirms: { url: string; at: number }[] = [];
  const published: (DeepCurrent | null)[] = [];
  const deps: Deps = {
    store: fake.store,
    driver: browser.driver,
    confirmStatus: async (url) => {
      confirms.push({ url, at: clock });
      return confirmed;
    },
    chain: [],
    sessionSeconds: 300,
    browserSecondsCap: 3000,
    now: () => new Date(clock),
    publish: ({ current }) => {
      published.push(current ? { ...current } : null);
    },
    // time moves only when the run waits: a poll moves it two seconds
    sleep: async (ms) => {
      clock += ms;
    },
    createGenerate: () => ({
      browseGenerate: async () => {
        throw new Error("the fake page never calls the model");
      },
      requests: () => 4,
      providers: () => ["google"],
      exhausted: () => false,
      timeUp: () => false,
    }),
  };
  const advance = (ms: number) => {
    clock += ms;
  };
  return { ...fake, ...browser, deps, visited, confirms, published, advance };
};

const notes = (steps: DeepStep[]) => steps.filter((step) => step.kind === "check" && step.params.toVerify === true).map((step) => step.messageKey);
const MENU = `${SITE}/menu`;
const menuLink = async () => [{ selector: MENU, description: "Menu" }];

describe("runDeepSearch", () => {
  it("analyses a batch of two in order, each in its own session, released after", async () => {
    const t = setup([lead("l1"), lead("l2", { website: null, domain: null, socialLinks: [] })]);
    const result = await runDeepSearch({ batchId: "b1", userId: "u1" }, t.deps);
    expect(result.outcomes).toEqual([
      { analysisId: "a0", status: "done" },
      { analysisId: "a1", status: "done" },
    ]);
    expect(t.driver.createSession).toHaveBeenCalledTimes(2);
    expect(t.driver.release.mock.calls).toEqual([["session-0"], ["session-1"]]);
    // the first lead's site comes before the second lead's DuckDuckGo search
    expect(t.visited[0]).toContain("brasserie-lamia.ma");
    expect(t.visited.at(-1)).toContain("html.duckduckgo.com");
  });

  it("writes the measured browser seconds and gives back the unused claim", async () => {
    const t = setup([lead("l1")]);
    await runDeepSearch({ batchId: "b1", userId: "u1" }, t.deps);
    const final = t.rows[0]!.patches.at(-1)!;
    expect(final).toMatchObject({ status: "done", browserSeconds: 120, aiRequests: 4, countsTowardCap: true });
    expect(t.quota.claimed).toEqual([300]);
    expect(t.quota.released).toContainEqual({ key: "browser_seconds", amount: 180 });
  });

  it("turns a dead booking link into a finding with a quote from the page and a screenshot", async () => {
    const t = setup([lead("l1")], {
      [`${SITE}/reservation`]: { status: 404, text: "Not Found. The requested URL was not found on this server." },
    });
    await runDeepSearch({ batchId: "b1", userId: "u1" }, t.deps);
    const [saved] = t.saved;
    expect(saved?.findingKeys).toContain("booking_broken");
    const evidence = saved?.evidence.find((item) => item.key === "booking_broken");
    expect(evidence).toMatchObject({ url: `${SITE}/reservation`, excerpt: expect.stringContaining("Not Found") });
    expect(evidence?.screenshot).toBeInstanceOf(Buffer);
  });

  it("pauses on a bot check, hands the browser over, and resumes when the user hands it back", async () => {
    const t = setup(
      [lead("l1")],
      { [`${SITE}/`]: { reads: [{ ...OK_SITE, state: "bot_check" }, OK_SITE] } },
      {
        onPoll: (row, polls) => {
          if (polls === 2) row.control = "agent";
          if (polls === 2) row.status = "running";
        },
      },
    );
    const result = await runDeepSearch({ batchId: "b1", userId: "u1" }, t.deps);
    expect(result.outcomes[0]?.status).toBe("done");
    const patches = t.rows[0]!.patches;
    expect(patches).toContainEqual({ status: "waiting_user", control: "user", pauseReason: "bot_check" });
    const kinds = t.rows[0]!.steps.map((step) => `${step.kind}:${step.messageKey}`);
    expect(kinds).toContain("pause:bot_check");
    expect(kinds).toContain("handback:resumeHere");
  });

  it("skips the paused step when the user asks to", async () => {
    const t = setup(
      [lead("l1")],
      { [`${SITE}/`]: { reads: [{ ...OK_SITE, state: "cookie_wall" }] } },
      {
        onPoll: (row) => {
          row.skipRequested = true;
        },
      },
    );
    await runDeepSearch({ batchId: "b1", userId: "u1" }, t.deps);
    const row = t.rows[0]!;
    expect(row.steps.map((step) => step.messageKey)).toContain("skipped");
    expect(row.patches).toContainEqual({ skipRequested: false, control: "agent", status: "running", pauseReason: null });
    expect(row.status).toBe("done");
  });

  it("releases the session even when the browser fails mid-analysis", async () => {
    const t = setup([lead("l1")]);
    t.driver.attach.mockRejectedValueOnce(new Error("cdp closed"));
    const result = await runDeepSearch({ batchId: "b1", userId: "u1" }, t.deps);
    expect(result.outcomes[0]?.status).toBe("failed");
    expect(t.driver.release).toHaveBeenCalledWith("session-0");
    // a technical failure on an active row is given back, once, by the write that marks it failed
    expect(t.rows[0]!.patches.at(-1)).toMatchObject({ status: "failed", countsTowardCap: false, errorKey: "errors.deep.browserUnavailable" });
    expect(t.quota.refunded).toBe(1);
  });

  it("fails as an unavailable browser when the session cannot be created, counting no browser seconds", async () => {
    const t = setup([lead("l1")]);
    t.driver.createSession.mockRejectedValueOnce(new Error("extension upload refused"));
    const result = await runDeepSearch({ batchId: "b1", userId: "u1" }, t.deps);
    expect(result.outcomes[0]?.status).toBe("failed");
    expect(t.driver.attach).not.toHaveBeenCalled();
    expect(t.driver.release).not.toHaveBeenCalled();
    expect(t.rows[0]!.patches.at(-1)).toMatchObject({ status: "failed", countsTowardCap: false, errorKey: "errors.deep.browserUnavailable", browserSeconds: 0 });
    expect(t.quota.released).toContainEqual({ key: "browser_seconds", amount: 300 });
  });

  it("keeps going when one page throws, and still releases the browser", async () => {
    const t = setup([lead("l1")]);
    const goto = t.page.goto;
    t.page.goto = async (url) => {
      if (url.includes("instagram")) throw new Error("navigation timeout");
      return goto(url);
    };
    const result = await runDeepSearch({ batchId: "b1", userId: "u1" }, t.deps);
    expect(result.outcomes[0]?.status).toBe("done");
    expect(t.rows[0]!.steps.map((step) => step.messageKey)).toContain("stepError");
    expect(t.driver.release).toHaveBeenCalledTimes(1);
  });

  it("opens no browser once the month's browser seconds are spent", async () => {
    const t = setup([lead("l1")], {}, { browserBudget: false });
    const result = await runDeepSearch({ batchId: "b1", userId: "u1" }, t.deps);
    expect(result.outcomes[0]?.status).toBe("failed");
    expect(t.driver.createSession).not.toHaveBeenCalled();
    expect(t.rows[0]!.patches.at(-1)).toMatchObject({ errorKey: "errors.deep.monthBudget", countsTowardCap: false });
  });

  it("never navigates outside the allow-list, whatever a page links to", async () => {
    const t = setup([lead("l1")]);
    t.page.observe = async () => [
      { selector: "https://www.google.com/maps/place/lamia", description: "Google Maps" },
      { selector: "https://booking-partner.com/lamia", description: "Réserver" },
    ];
    await runDeepSearch({ batchId: "b1", userId: "u1" }, t.deps);
    expect(t.visited.some((url) => url.includes("google") || url.includes("booking-partner"))).toBe(false);
    expect(t.rows[0]!.steps.filter((step) => step.messageKey === "offList")).toHaveLength(2);
  });

  it("ends an analysis that outlives its session as expired, keeping what it found", async () => {
    const t = setup([lead("l1")], {
      [`${SITE}/reservation`]: { status: 404, text: "Not Found. The requested URL was not found on this server." },
    });
    // the instagram page takes ten minutes to answer
    const goto = t.page.goto;
    let clockJump = false;
    t.page.goto = async (url) => {
      if (url.includes("instagram") && !clockJump) {
        clockJump = true;
        await t.deps.sleep!(600_000);
      }
      return goto(url);
    };
    const result = await runDeepSearch({ batchId: "b1", userId: "u1" }, t.deps);
    expect(result.outcomes[0]?.status).toBe("expired");
    expect(t.saved[0]?.findingKeys).toContain("booking_broken");
    expect(t.rows[0]!.patches.at(-1)).toMatchObject({ status: "expired", countsTowardCap: true });
  });
  describe("only what our code verified becomes a finding", () => {
    const HTTP_SITE = "http://www.brasserie-lamia.ma";

    it("opens an http listing over https first and never reports HTTPS", async () => {
      const t = setup([lead("l1", { website: `${HTTP_SITE}/` })]);
      await runDeepSearch({ batchId: "b1", userId: "u1" }, t.deps);
      expect(t.visited[0]).toBe("https://www.brasserie-lamia.ma/");
      expect(t.saved).toHaveLength(0);
      expect(t.rows[0]!.steps.some((step) => step.kind === "finding")).toBe(false);
    });

    it("falls back to http when the browser can't load https, still with no HTTPS finding", async () => {
      const t = setup([lead("l1", { website: `${HTTP_SITE}/` })]);
      const goto = t.page.goto;
      t.page.goto = async (url) => {
        if (url === "https://www.brasserie-lamia.ma/") throw new Error("net::ERR_SSL_PROTOCOL_ERROR");
        return goto(url);
      };
      await runDeepSearch({ batchId: "b1", userId: "u1" }, t.deps);
      expect(t.visited[0]).toBe(`${HTTP_SITE}/`);
      const keys = t.rows[0]!.steps.map((step) => step.messageKey);
      expect(keys).toContain("siteRead");
      expect(keys).not.toContain("stepError");
      expect(t.saved).toHaveLength(0);
    });

    it("keeps a 404 the second fetch confirms, at least 3 seconds after the browser load", async () => {
      const t = setup([lead("l1")], { [MENU]: { status: 404, text: "Not Found. The requested URL was not found on this server." } }, {}, "error");
      t.page.observe = menuLink;
      await runDeepSearch({ batchId: "b1", userId: "u1" }, t.deps);
      expect(t.saved[0]?.findingKeys).toEqual(["link_broken"]);
      expect(t.saved[0]?.evidence).toEqual([expect.objectContaining({ key: "link_broken", url: MENU })]);
      expect(t.confirms).toHaveLength(1);
      expect(t.confirms[0]).toMatchObject({ url: MENU });
      const loadedAt = new Date("2026-12-12T10:00:00Z").getTime();
      expect(t.confirms[0]!.at - loadedAt).toBeGreaterThanOrEqual(3000);
    });

    it("drops a 404 the page no longer answers, with a note that the error passed", async () => {
      const t = setup([lead("l1")], { [MENU]: { status: 404 } }, {}, "ok");
      t.page.observe = menuLink;
      await runDeepSearch({ batchId: "b1", userId: "u1" }, t.deps);
      expect(t.saved).toHaveLength(0);
      expect(t.rows[0]!.steps).toContainEqual(expect.objectContaining({ kind: "check", messageKey: "errorPassed", params: { page: "/menu", status: 404 } }));
    });

    it("drops a 404 the second fetch couldn't check, with a «Non vérifié» note", async () => {
      const t = setup([lead("l1")], { [MENU]: { status: 404 } }, {}, "unchecked");
      t.page.observe = menuLink;
      await runDeepSearch({ batchId: "b1", userId: "u1" }, t.deps);
      expect(t.saved).toHaveLength(0);
      expect(t.rows[0]!.steps.map((step) => step.messageKey)).toContain("errorUnchecked");
    });

    it("writes an empty page the model read as a note to check, never a finding", async () => {
      const t = setup([lead("l1")], { [MENU]: { reads: [{ ...OK_SITE, kind: "menu", problem: "empty", excerpt: "" }] } });
      t.page.observe = menuLink;
      await runDeepSearch({ batchId: "b1", userId: "u1" }, t.deps);
      expect(t.saved).toHaveLength(0);
      expect(t.confirms).toHaveLength(0);
      expect(t.rows[0]!.steps).toContainEqual(expect.objectContaining({ kind: "check", messageKey: "pageLooksEmpty", params: { toVerify: true }, url: MENU }));
    });

    it("keeps form errors, phone-only booking and social activity as notes, score unchanged", async () => {
      const t = setup([lead("l1"), lead("l2", { website: null, domain: null })], {
        [`${SITE}/`]: { reads: [{ ...OK_SITE, problem: "form_error", hasBookingPath: false }] },
        [`${SITE}/reservation`]: { reads: [{ ...OK_SITE, kind: "booking", problem: "phone_only_booking", hasBookingPath: false }] },
        "https://www.instagram.com/lamia": {
          text: "Brasserie Lamia. Dernière publication le 3 décembre 2025",
          reads: [{ ...OK_SOCIAL, activity: "inactive", lastPostDate: "3 décembre 2025", showsWebsite: false }],
        },
      });
      await runDeepSearch({ batchId: "b1", userId: "u1" }, t.deps);
      expect(t.saved).toHaveLength(0);
      const row = t.rows[0]!;
      expect(notes(row.steps)).toEqual(expect.arrayContaining(["formLooksBroken", "phoneOnlyBooking", "socialRead"]));
      // the lead without a site: its social page shows none, a note too
      expect(notes(t.rows[1]!.steps)).toContain("socialNoWebsite");
      expect(row.steps.some((step) => step.kind === "finding")).toBe(false);
      // the model's date stays only because it is really on the page
      expect(row.steps.find((step) => step.messageKey === "socialRead")?.params).toMatchObject({ activity: "inactive", lastPost: "3 décembre 2025", toVerify: true });
      expect(row.patches.at(-1)).toMatchObject({ scoreAfter: 56 });
      expect(t.rows[1]!.patches.at(-1)).toMatchObject({ scoreAfter: 56 });
    });

    it("names how many pages were read when no booking was seen, and drops a date the page doesn't show", async () => {
      const t = setup([lead("l1")], {
        [`${SITE}/`]: { reads: [{ ...OK_SITE, hasBookingPath: false }] },
        [`${SITE}/reservation`]: { reads: [{ ...OK_SITE, hasBookingPath: false }] },
        "https://www.instagram.com/lamia": { reads: [{ ...OK_SOCIAL, lastPostDate: "12 mars" }] },
      });
      await runDeepSearch({ batchId: "b1", userId: "u1" }, t.deps);
      const steps = t.rows[0]!.steps;
      expect(steps.find((step) => step.messageKey === "noBookingSeen")?.params).toEqual({ count: 2, toVerify: true });
      expect(steps.find((step) => step.messageKey === "socialRead")?.params).toMatchObject({ activity: "active", lastPost: null });
      expect(t.saved).toHaveLength(0);
    });

    it("writes WhatsApp as the only contact as a note", async () => {
      const t = setup([lead("l1")], {
        [`${SITE}/`]: { text: "Commandez sur WhatsApp au 06 12 34 56 78", links: [{ href: "https://wa.me/212612345678", text: "WhatsApp" }] },
      });
      t.page.observe = async () => [];
      await runDeepSearch({ batchId: "b1", userId: "u1" }, t.deps);
      expect(notes(t.rows[0]!.steps)).toContain("whatsappOnly");
      expect(t.saved).toHaveLength(0);
    });
  });

  describe("review fixes", () => {
    afterEach(() => {
      vi.useRealTimers();
    });

    it("pauses on a 403 page that shows a bot check, and saves no finding", async () => {
      const t = setup(
        [lead("l1")],
        { [`${SITE}/`]: { status: 403, reads: [{ ...OK_SITE, state: "bot_check" }, OK_SITE] } },
        {
          onPoll: (row, polls) => {
            if (polls === 2) Object.assign(row, { control: "agent", status: "running" });
          },
        },
      );
      await runDeepSearch({ batchId: "b1", userId: "u1" }, t.deps);
      expect(t.rows[0]!.steps.map((step) => `${step.kind}:${step.messageKey}`)).toContain("pause:bot_check");
      expect(t.confirms.map((item) => item.url)).not.toContain(`${SITE}/`);
      expect(t.saved).toHaveLength(0);
    });

    it("notes a 403 page that reads fine as unchecked, never broken", async () => {
      const t = setup([lead("l1")], { [`${SITE}/`]: { status: 403 } });
      await runDeepSearch({ batchId: "b1", userId: "u1" }, t.deps);
      expect(t.rows[0]!.steps).toContainEqual(expect.objectContaining({ kind: "check", messageKey: "errorUnchecked", params: { page: "brasserie-lamia.ma", status: 403 } }));
      expect(t.rows[0]!.steps.filter((step) => step.messageKey === "errorUnchecked" && step.params.status === 403)).toHaveLength(1);
      expect(t.confirms.map((item) => item.url)).not.toContain(`${SITE}/`);
      expect(t.saved).toHaveLength(0);
    });

    it("keeps a confirmed 404 with an empty body, quoting its status", async () => {
      const t = setup([lead("l1")], { [MENU]: { status: 404, text: "" } }, {}, "error");
      t.page.observe = menuLink;
      await runDeepSearch({ batchId: "b1", userId: "u1" }, t.deps);
      expect(t.saved[0]?.evidence).toEqual([expect.objectContaining({ key: "link_broken", url: MENU, excerpt: "HTTP 404" })]);
    });

    it("writes the note on the page read after the hand-back, not the one before the pause", async () => {
      const CONTACT = `${SITE}/contact`;
      const t = setup(
        [lead("l1")],
        {
          [`${SITE}/`]: { reads: [{ ...OK_SITE, state: "cookie_wall" }] },
          [CONTACT]: { reads: [{ ...OK_SITE, kind: "contact", problem: "form_error" }] },
        },
        {
          onPoll: (row, polls) => {
            if (polls === 1) t.moveTo(CONTACT);
            if (polls === 2) Object.assign(row, { control: "agent", status: "running" });
          },
        },
      );
      t.page.observe = async () => [];
      await runDeepSearch({ batchId: "b1", userId: "u1" }, t.deps);
      expect(t.rows[0]!.steps).toContainEqual(expect.objectContaining({ messageKey: "formLooksBroken", url: CONTACT }));
    });

    it("ends as expired when a reading comes back after the session, keeping what was found before", async () => {
      const t = setup([lead("l1")], { [`${SITE}/reservation`]: { status: 404, text: "Not Found. The requested URL was not found on this server." } });
      const extract = t.page.extract;
      t.page.extract = async (instruction, schema) => {
        if (instruction === SOCIAL_PAGE_INSTRUCTION) t.advance(600_000);
        return extract(instruction, schema);
      };
      const result = await runDeepSearch({ batchId: "b1", userId: "u1" }, t.deps);
      expect(result.outcomes[0]?.status).toBe("expired");
      expect(t.saved[0]?.findingKeys).toContain("booking_broken");
      expect(t.rows[0]!.steps.some((step) => step.messageKey === "socialRead")).toBe(false);
    });

    it("reads a budget stop that comes back as another error class as the AI budget, once, and ends the plan", async () => {
      const t = setup([lead("l1")]);
      let exhausted = false;
      t.deps.createGenerate = () => ({
        browseGenerate: async () => {
          throw new Error("unused");
        },
        requests: () => 15,
        providers: () => [],
        exhausted: () => exhausted,
        timeUp: () => false,
      });
      t.page.extract = async () => {
        exhausted = true;
        throw new Error("StagehandError: browse budget spent");
      };
      await runDeepSearch({ batchId: "b1", userId: "u1" }, t.deps);
      const keys = t.rows[0]!.steps.map((step) => step.messageKey);
      expect(keys.filter((key) => key === "aiBudget")).toHaveLength(1);
      expect(keys).not.toContain("stepError");
      expect(t.visited.some((url) => url.includes("instagram"))).toBe(false);
    });

    it("ends as expired, not on the AI budget, when a model call stops for the session clock", async () => {
      const t = setup([lead("l1")]);
      let timeUp = false;
      t.deps.createGenerate = () => ({
        browseGenerate: async () => {
          throw new Error("unused");
        },
        requests: () => 1,
        providers: () => [],
        exhausted: () => false,
        timeUp: () => timeUp,
      });
      // the chain gave up for time with most of the session still on the clock, and Stagehand rebuilt the error
      t.page.extract = async () => {
        timeUp = true;
        throw new Error("StagehandError: every model in the chain refused or failed");
      };
      const result = await runDeepSearch({ batchId: "b1", userId: "u1" }, t.deps);
      expect(result.outcomes[0]?.status).toBe("expired");
      expect(t.rows[0]!.steps.map((step) => step.messageKey)).not.toContain("aiBudget");
    });

    it("releases the browser after 10 s when detach never settles", async () => {
      vi.useFakeTimers();
      const t = setup([lead("l1", { website: null, domain: null, socialLinks: [] })]);
      t.driver.attach.mockResolvedValueOnce({ page: t.page, detach: () => new Promise<undefined>(() => undefined) });
      const run = runDeepSearch({ batchId: "b1", userId: "u1" }, t.deps);
      await vi.advanceTimersByTimeAsync(9_000);
      expect(t.driver.release).not.toHaveBeenCalled();
      await vi.advanceTimersByTimeAsync(1_000);
      await run;
      expect(t.driver.release).toHaveBeenCalledWith("session-0");
    });

    it("gives nothing back when the user stopped the row before it could fail", async () => {
      const t = setup([lead("l1")], {}, { onLoadLead: (row) => Object.assign(row, { status: "canceled" }) });
      const result = await runDeepSearch({ batchId: "b1", userId: "u1" }, t.deps);
      expect(result.outcomes[0]?.status).toBe("canceled");
      expect(t.quota.refunded).toBe(0);
    });

    it("follows the row when a take-over replaces the pause reason", async () => {
      const t = setup(
        [lead("l1")],
        { [`${SITE}/`]: { reads: [{ ...OK_SITE, state: "bot_check" }, OK_SITE] } },
        {
          onPoll: (row, polls) => {
            if (polls === 1) row.pauseReason = "user";
            if (polls === 3) Object.assign(row, { control: "agent", status: "running", pauseReason: null });
          },
        },
      );
      await runDeepSearch({ batchId: "b1", userId: "u1" }, t.deps);
      const reasons = t.published.map((current) => current?.pauseReason);
      expect(reasons.indexOf("user")).toBeGreaterThan(reasons.indexOf("bot_check"));
    });

    it("notes a link it can't read inside a closed frame instead of dropping it", async () => {
      const t = setup([lead("l1")]);
      t.page.observe = async () => [{ selector: "xpath=/html[1]/body[1]/iframe[1]/html[1]/body[1]/a[1]", description: "Réserver" }];
      t.page.hrefOf = async () => ({ href: null, reached: false });
      await runDeepSearch({ batchId: "b1", userId: "u1" }, t.deps);
      expect(t.rows[0]!.steps).toContainEqual(expect.objectContaining({ kind: "check", messageKey: "linkUnreadable", params: { page: "Réserver" } }));
    });

    it("gives the browser seconds back on the day they were claimed, across Morocco midnight", async () => {
      const t = setup([lead("l1", { socialLinks: [] })]);
      let clock = new Date("2026-12-12T22:30:00Z").getTime();
      t.deps.now = () => new Date(clock);
      const extract = t.page.extract;
      t.page.extract = async (instruction, schema) => {
        clock += 3 * 3_600_000;
        return extract(instruction, schema);
      };
      await runDeepSearch({ batchId: "b1", userId: "u1" }, t.deps);
      const [at] = t.quota.claimedAt;
      expect(at?.toISOString()).toBe("2026-12-12T22:30:00.000Z");
      expect(moroccoDay(new Date(clock))).not.toBe(moroccoDay(at!));
      expect(t.quota.releasedDays).toEqual([moroccoDay(at!)]);
    });

    describe("a take-over at a checkpoint", () => {
      const CONTACT = `${SITE}/contact`;
      const GOOGLE = "https://www.google.com/";
      const takeOverAt = (t: ReturnType<typeof setup>, call: number) => {
        let calls = 0;
        const readControl = t.store.readControl;
        t.store.readControl = async (id, userId) => {
          if (++calls === call) Object.assign(t.rows[0]!, { control: "user", status: "waiting_user", pauseReason: "user" });
          return readControl(id, userId);
        };
      };
      const watchReads = (t: ReturnType<typeof setup>) => {
        const reads: string[] = [];
        const { extract, observe } = t.page;
        t.page.extract = async (instruction, schema) => {
          reads.push(await t.page.url());
          return extract(instruction, schema);
        };
        t.page.observe = async (instruction) => {
          reads.push(await t.page.url());
          return observe(instruction);
        };
        return reads;
      };

      it("never reads an off-list page the user left the browser on", async () => {
        const t: ReturnType<typeof setup> = setup(
          [lead("l1", { socialLinks: [] })],
          { [GOOGLE]: { reads: [{ ...OK_SITE, problem: "form_error" }] } },
          {
            onPoll: (row, polls) => {
              if (polls === 1) t.moveTo(GOOGLE);
              if (polls === 2) Object.assign(row, { control: "agent", status: "running", pauseReason: null });
            },
          },
        );
        // call 1 is the home visit's checkpoint, call 2 the one before its reading
        takeOverAt(t, 2);
        const reads = watchReads(t);
        await runDeepSearch({ batchId: "b1", userId: "u1" }, t.deps);
        expect(reads).not.toContain(GOOGLE);
        expect(t.rows[0]!.steps).toContainEqual(expect.objectContaining({ kind: "skip", messageKey: "redirectOffList", params: { host: "google.com" } }));
        expect(t.saved).toHaveLength(0);
      });

      it("reads the lead's own page the user left the browser on, and notes it there", async () => {
        const t: ReturnType<typeof setup> = setup(
          [lead("l1", { socialLinks: [] })],
          { [CONTACT]: { reads: [{ ...OK_SITE, kind: "contact", problem: "form_error" }] } },
          {
            onPoll: (row, polls) => {
              if (polls === 1) t.moveTo(CONTACT);
              if (polls === 2) Object.assign(row, { control: "agent", status: "running", pauseReason: null });
            },
          },
        );
        takeOverAt(t, 2);
        const reads = watchReads(t);
        t.page.observe = async () => [];
        await runDeepSearch({ batchId: "b1", userId: "u1" }, t.deps);
        expect(reads).toContain(CONTACT);
        expect(t.rows[0]!.steps).toContainEqual(expect.objectContaining({ messageKey: "formLooksBroken", url: CONTACT }));
        expect(t.rows[0]!.steps.some((step) => step.messageKey === "redirectOffList")).toBe(false);
      });

      it("doesn't pin the home page's 403 on the page the user moved to before the first reading", async () => {
        const t: ReturnType<typeof setup> = setup(
          [lead("l1", { socialLinks: [] })],
          { [`${SITE}/`]: { status: 403 } },
          {
            onPoll: (row, polls) => {
              if (polls === 1) t.moveTo(CONTACT);
              if (polls === 2) Object.assign(row, { control: "agent", status: "running", pauseReason: null });
            },
          },
        );
        takeOverAt(t, 2);
        t.page.observe = async () => [];
        await runDeepSearch({ batchId: "b1", userId: "u1" }, t.deps);
        expect(t.rows[0]!.steps.some((step) => step.messageKey === "errorUnchecked" && step.params.status === 403)).toBe(false);
      });
    });

    it("fails the analysis and gives it back when its findings can't be saved", async () => {
      const t = setup([lead("l1")], {
        [`${SITE}/reservation`]: { status: 404, text: "Not Found. The requested URL was not found on this server." },
      });
      t.store.saveResult = async () => {
        throw new Error("connection reset");
      };
      const fail = vi.spyOn(t.store, "fail");
      const result = await runDeepSearch({ batchId: "b1", userId: "u1" }, t.deps);
      expect(result.outcomes[0]?.status).toBe("failed");
      expect(fail).toHaveBeenCalledOnce();
      expect(fail.mock.calls[0]?.[2]).toMatchObject({ errorKey: "errors.deep.notSaved", scoreAfter: 56 });
      const keys = t.rows[0]!.steps.map((step) => step.messageKey);
      expect(keys.filter((key) => key === "notSaved")).toHaveLength(1);
      expect(keys).not.toContain("summary");
      expect(t.quota.refunded).toBe(1);
    });
  });
});
