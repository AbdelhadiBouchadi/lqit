import { lookup } from "node:dns/promises";

import { describe, expect, it } from "vitest";

import { moroccoDay } from "@/modules/business-profile/lib/draft-cap";
import { DEMO_REPLAY_BATCH_ID } from "@/modules/deep-search/constants";
import replayJson from "@/modules/deep-search/demo/replay.json";
import { replayChapters } from "@/modules/deep-search/lib/replay";
import { replayFileSchema } from "@/modules/deep-search/schemas";
import { NEED_SIGNAL_KEYS } from "@/modules/icps/constants";
import { LEAD_STATUSES } from "@/modules/leads/constants";

import { buildDemoData, DEMO_DOMAIN_SUFFIX, DEMO_USER_ID } from "./demo-data";

const NOW = new Date("2026-12-13T10:00:00Z");
const replay = replayFileSchema.parse(replayJson);
const data = buildDemoData(NOW, replay);

// the recorded site is the only exception: Abdelhadi's own fictitious restaurant on vercel.app
const isReplayHost = (domain: string) => domain === replay.domain && (domain.endsWith(".vercel.app") || domain.endsWith(DEMO_DOMAIN_SUFFIX));

describe("demo replay file", () => {
  it("passes the journal schema, with no page url and its chapter marks", () => {
    expect(replay.steps.every((step) => step.url === undefined)).toBe(true);
    expect(replay.chapters).toEqual(replayChapters(replay.steps));
    expect(replay.steps.at(-1)?.at ?? Infinity).toBeLessThanOrEqual(replay.durationSeconds);
  });
});

describe("demo data", () => {
  it("is an account of about 80 leads over five searches, one of them failed", () => {
    expect(data.leads.length).toBeGreaterThanOrEqual(75);
    expect(data.leads.length).toBeLessThanOrEqual(85);
    expect(data.searches).toHaveLength(5);
    expect(data.searches.filter((search) => search.status === "failed")).toHaveLength(1);
    expect(data.searches.filter((search) => search.sources?.includes("osm"))).toHaveLength(1);
    expect(data.searches.find((search) => search.deepSearchBest)?.progress?.steps.at(-1)?.params.batchId).toBe(DEMO_REPLAY_BATCH_ID);
  });

  it("shows every lead status and every need signal", () => {
    expect(new Set(data.leads.map((lead) => lead.status))).toEqual(new Set(LEAD_STATUSES));
    expect(new Set(data.signals.map((signal) => signal.kind))).toEqual(new Set(NEED_SIGNAL_KEYS));
  });

  it("keeps every score inside the database's checks", () => {
    for (const lead of data.leads) {
      expect(lead.fitScore).toBeGreaterThanOrEqual(0);
      expect(lead.fitScore).toBeLessThanOrEqual(40);
      expect(lead.needScore).toBeGreaterThanOrEqual(0);
      expect(lead.needScore).toBeLessThanOrEqual(60);
      expect(lead.score).toBe(lead.fitScore + lead.needScore);
    }
  });

  it("drafts about ten leads, in every channel and both languages", () => {
    expect(new Set(data.drafts.map((draft) => draft.leadId)).size).toBe(10);
    expect(new Set(data.drafts.map((draft) => `${draft.channel}-${draft.language}`)).size).toBe(6);
  });

  it("replays one batch of two finished analyses, the recorded one first", () => {
    expect(data.analyses.map((analysis) => [analysis.batchId, analysis.position, analysis.status])).toEqual([
      [DEMO_REPLAY_BATCH_ID, 0, "done"],
      [DEMO_REPLAY_BATCH_ID, 1, "done"],
    ]);
    const recorded = data.leads.find((lead) => lead.id === data.analyses[0]?.leadId);
    expect(recorded?.domain).toBe(replay.domain);
    expect(recorded?.score).toBe(data.analyses[0]?.scoreAfter);
  });

  it("uses unique ids, all of them the demo user's", () => {
    for (const rows of [data.leads, data.signals, data.evidence, data.events, data.drafts, data.analyses, data.searches, data.icps]) {
      const ids = rows.map((row) => row.id);
      expect(new Set(ids).size).toBe(ids.length);
      expect(rows.every((row) => row.userId === DEMO_USER_ID)).toBe(true);
    }
  });

  it("never counts toward a cap and is never dated today, so real accounts keep their whole day", () => {
    const today = moroccoDay(NOW);
    expect(data.searches.every((search) => search.countsTowardCap === false)).toBe(true);
    expect(data.analyses.every((analysis) => analysis.countsTowardCap === false)).toBe(true);
    for (const row of [...data.searches, ...data.analyses]) expect(moroccoDay(row.createdAt ?? NOW)).not.toBe(today);
    for (const row of [...data.leads, ...data.events, ...data.drafts]) expect((row.createdAt ?? NOW).getTime()).toBeLessThan(NOW.getTime());
  });
});

describe("demo places are fictitious", () => {
  it("use our own ids, invented numbers and reserved domains", () => {
    for (const lead of data.leads) {
      if (lead.source === "overture") expect(lead.overtureId).toMatch(/^demo_/);
      else expect(lead.osmId).toBeLessThan(0);
      for (const phone of lead.phones ?? []) expect(phone).toMatch(/^\+212 5 00 00 00 \d{2}$/);
      for (const link of lead.socialLinks ?? []) expect(link.url).toMatch(/^https:\/\/(www\.facebook\.com\/demo-|www\.instagram\.com\/demo\.|wa\.me\/2125000000\d{2}$)/);
      if (lead.domain && !isReplayHost(lead.domain)) expect(lead.domain.endsWith(DEMO_DOMAIN_SUFFIX)).toBe(true);
    }
  });

  it("have no domain that resolves", { timeout: 30_000 }, async () => {
    const domains = [...new Set(data.leads.flatMap((lead) => (lead.domain && !isReplayHost(lead.domain) ? [lead.domain] : [])))];
    expect(domains.length).toBeGreaterThan(0);
    const resolved = await Promise.all(
      domains.map((domain) =>
        lookup(domain).then(
          () => domain,
          () => null,
        ),
      ),
    );
    expect(resolved.filter(Boolean)).toEqual([]);
  });
});
