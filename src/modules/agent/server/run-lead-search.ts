import "server-only";

import { and, eq, inArray, or, sql } from "drizzle-orm";

import { db as defaultDb } from "@/database";
import { leadEvents, leadEvidence, leadSearches, leads, leadSignals, places } from "@/database/schema";
import { haversineKm } from "@/lib/geo";
import { placeLabel } from "@/lib/morocco-cities";
import type { PlacesQuery } from "@/lib/places";
import { safeExternalUrl } from "@/lib/safe-url";
import type { NeedSignalKey } from "@/modules/icps/constants";
import { fitScore, listingPoints } from "@/modules/icps/lib/fit-score";
import { needScore } from "@/modules/icps/lib/need-score";
import { ACTIVE_STATUSES, SEARCH_ERROR_KEYS, type LeadSourceKey, type SearchErrorKey } from "@/modules/lead-searches/constants";
import { buildPlacesQuery } from "@/modules/lead-searches/lib/build-places-query";
import { aiRequestBudget } from "@/modules/lead-searches/lib/estimate-search";
import { addEvent, closeProgress, finishStep, initialProgress, startStep, updateStep, wantsDeepSearch } from "@/modules/lead-searches/lib/progress";
import { DEEP_BATCH_MAX } from "@/modules/deep-search/constants";
import { pickBest } from "@/modules/deep-search/lib/budget";
import {
  type FoundLead,
  type IcpSnapshot,
  leadExtractionBatchSchema,
  type LeadScoreBatch,
  leadScoreBatchSchema,
  type SearchProgress,
  type StepParams,
} from "@/modules/lead-searches/schemas";
import { EVIDENCE_EXCERPT_MAX, type SocialKind } from "@/modules/leads/constants";
import type { SiteContact, SocialLink } from "@/modules/leads/schemas";

import { type GenerateStructuredResult, generateStructured } from "./generate";
import { checkSite, type CheckedSite, type LcpProbe, type PageFetcher } from "./lib/check-site";
import { normalizeDomain, sortUrls } from "./lib/classify-website";
import { cleanText } from "./lib/clean-text";
import { dedupePlaces } from "./lib/dedupe-places";
import { AiQuotaError } from "./lib/fallback";
import { mapWithConcurrency, PSI_CONCURRENCY } from "./lib/pagespeed";
import { pickPages } from "./lib/pick-pages";
import { findContacts, findCopyrightExcerpt, findSocialLinks, verifiedYear } from "./lib/site-contacts";
import { type DetectedSignal, detectSignals, topSignal } from "./lib/site-signals";
import type { ModelEntry } from "./models";
import { buildExtractPrompt, buildScorePrompt, EXTRACT_INSTRUCTIONS, SCORE_INSTRUCTIONS } from "./prompts/lead-search";
import type { CandidatePlace, LeadSource } from "./sources/types";

export const AI_BATCH_SIZE = 10;
// the pre-rank keeps a quarter more than the target, so known leads and weak fits still leave enough
export const READ_FACTOR = 1.25;
const EXTRA_PAGES_PER_SITE = 2;

type Db = typeof defaultDb;
type Generate = typeof generateStructured;

// a type alias, not an interface, so it passes as run metadata json
export type RunCounters = {
  aiRequests: number;
  inputTokens: number;
  outputTokens: number;
  overpassRequests: number;
  pagesFetched: number;
  sitesChecked: number;
  placesFound: number;
  placesWithWebsite: number;
  placesWithSocial: number;
  leadsFound: number;
  leadsNew: number;
  leadsKnown: number;
};

export interface RunSnapshot {
  progress: SearchProgress;
  counters: RunCounters;
  found: FoundLead[];
}

export interface RunDeps {
  db?: Db;
  overture: LeadSource;
  osm: LeadSource;
  fetchPage: PageFetcher;
  probeLcp: LcpProbe;
  generate?: Generate;
  chains: { extract: ModelEntry[]; score: ModelEntry[] };
  minConfidence: number;
  // the OSM source counts its own requests, cache hits excluded
  overpassRequests?: () => number;
  // live progress for the run page; the database row stays the source of truth
  publish?: (snapshot: RunSnapshot) => Promise<void> | void;
  log?: (message: string, data?: Record<string, unknown>) => void;
  warn?: (message: string, data?: Record<string, unknown>) => void;
  now?: () => Date;
  // step 7, only when the search was launched with it: how many analyses are left, and the hand-off
  deepSearch?: DeepSearchHandoff;
}

export interface DeepSearchHandoff {
  // how many may start now, and when none, the budget that stops them ("userCap", "monthCap", …)
  remaining: () => Promise<{ count: number; blockedBy: string | null }>;
  // resolves to the batch id, or to the reason it was refused ("userCap", "startFailed", …)
  start: (leadIds: string[]) => Promise<{ batchId: string } | { refused: string }>;
}

export type RunOutcome =
  | { status: "completed"; leadsNew: number; leadsKnown: number; errorKey: SearchErrorKey | null }
  | { status: "failed"; errorKey: SearchErrorKey }
  | { status: "skipped" };

interface Candidate {
  place: CandidatePlace;
  ownSite: string | null;
  socials: SocialLink[];
  distanceKm: number | null;
  cityKey: string | null;
  checked: CheckedSite | null;
  signals: DetectedSignal[];
  pages: { url: string; text: string; html: string }[];
  contacts: SiteContact[];
  extracted: { companyName: string; neighbourhood: string; branchCount: number; sizeCue: string; copyrightYear: number | null } | null;
  copyright: { excerpt: string; highlight: string; url: string } | null;
}

const zeroCounters = (): RunCounters => ({
  aiRequests: 0,
  inputTokens: 0,
  outputTokens: 0,
  overpassRequests: 0,
  pagesFetched: 0,
  sitesChecked: 0,
  placesFound: 0,
  placesWithWebsite: 0,
  placesWithSocial: 0,
  leadsFound: 0,
  leadsNew: 0,
  leadsKnown: 0,
});

const chunk = <T>(items: readonly T[], size: number) =>
  Array.from({ length: Math.ceil(items.length / size) }, (_, index) => items.slice(index * size, index * size + size));

const nearestArea = (place: CandidatePlace, query: PlacesQuery) => {
  let best: { cityKey: string; distanceKm: number } | null = null;
  for (const area of query.areas) {
    const distanceKm = haversineKm(place, area);
    if (!best || distanceKm < best.distanceKm) best = { cityKey: area.cityKey, distanceKm };
  }
  return best;
};

const toSocialLinks = (urls: readonly { url: string; social?: SocialKind }[]): SocialLink[] =>
  urls.flatMap(({ url, social }) => {
    const safe = safeExternalUrl(url);
    return safe ? [{ kind: social ?? "other", url: safe }] : [];
  });

const listingOf = (place: CandidatePlace, contacts: readonly SiteContact[] = []) => ({
  hasPhone: place.phones.length > 0 || contacts.some((contact) => contact.kind === "phone"),
  hasEmail: place.emails.length > 0 || contacts.some((contact) => contact.kind === "email"),
  hasAddress: Boolean(place.address?.trim()),
  source: place.source,
  confidence: place.confidence,
});

// a reachable business with a strong gap is read and scored first
const preRank = (candidate: Candidate, wanted: readonly NeedSignalKey[]) =>
  needScore(candidate.signals, wanted).total + listingPoints(listingOf(candidate.place));

export const runLeadSearch = async ({ searchId, userId }: { searchId: string; userId: string }, deps: RunDeps): Promise<RunOutcome> => {
  const database = deps.db ?? defaultDb;
  const generate = deps.generate ?? generateStructured;
  const now = deps.now ?? (() => new Date());
  const log = deps.log ?? (() => {});
  const warn = deps.warn ?? log;

  const ownRow = and(eq(leadSearches.id, searchId), eq(leadSearches.userId, userId));
  // a canceled row is never written again by this run
  const activeRow = and(ownRow, inArray(leadSearches.status, [...ACTIVE_STATUSES]));

  const search = await database.query.leadSearches.findFirst({ where: activeRow });
  if (!search) {
    log("search not active, nothing to do", { searchId });
    return { status: "skipped" };
  }

  const icp: IcpSnapshot = search.icpSnapshot;
  const { targetCount, icpId } = search;
  const counters = zeroCounters();
  const found: FoundLead[] = [];
  const providers = new Set<string>(search.providersUsed);
  const sources = new Set<LeadSourceKey>();
  const signalCounts: Partial<Record<NeedSignalKey, number>> = {};
  let progress = initialProgress({ deepSearch: wantsDeepSearch(search.progress) });
  const budget = aiRequestBudget(search.targetCount);

  // one update per step boundary: counters, progress and the live copy move together
  const persist = async (extra: Partial<typeof leadSearches.$inferInsert> = {}) => {
    counters.overpassRequests = deps.overpassRequests?.() ?? 0;
    const rows = await database
      .update(leadSearches)
      .set({
        progress,
        ...counters,
        sources: [...sources],
        providersUsed: [...providers],
        signalCounts,
        ...extra,
      })
      .where(activeRow)
      .returning({ id: leadSearches.id });
    await deps.publish?.({ progress, counters: { ...counters }, found: [...found] });
    return rows.length > 0;
  };

  const fail = async (errorKey: SearchErrorKey): Promise<RunOutcome> => {
    progress = closeProgress(progress, now(), "failed");
    await persist({ status: "failed", errorKey, countsTowardCap: false, endedAt: now() });
    return { status: "failed", errorKey };
  };

  const trackAi = (result: Pick<GenerateStructuredResult<unknown>, "usage" | "provider" | "fellBack" | "failures">, step: "read_sites" | "score") => {
    counters.aiRequests += 1 + result.failures.length;
    counters.inputTokens += result.usage.inputTokens ?? 0;
    counters.outputTokens += result.usage.outputTokens ?? 0;
    providers.add(result.provider);
    const first = result.failures[0];
    if (result.fellBack && first) {
      progress = addEvent(progress, { step, type: "provider_fallback", from: first.provider, to: result.provider, reason: first.reason }, now());
    }
  };

  // prepare
  progress = startStep(progress, "prepare", now());
  const query = buildPlacesQuery(icp, { targetCount: search.targetCount, minConfidence: deps.minConfidence });
  const [release] = await database.select({ release: places.release }).from(places).limit(1);
  const prepareParams: StepParams = {
    categories: query.categories.length,
    radiusKm: icp.radiusKm,
    cities: icp.cities,
    release: release?.release ?? null,
  };
  progress = finishStep(progress, "prepare", now(), prepareParams);
  if (!(await persist({ status: "running", startedAt: now(), aiRequestBudget: budget, placesRelease: release?.release ?? null }))) {
    return { status: "skipped" };
  }

  // query_places: Overture first, OSM tops up a short answer or stands in when Overture fails
  progress = startStep(progress, "query_places", now());
  await persist();
  let overturePlaces: CandidatePlace[] = [];
  let overtureFailed = false;
  try {
    overturePlaces = await deps.overture.search(query, query.limit);
    if (overturePlaces.length > 0) sources.add("overture");
  } catch (error) {
    overtureFailed = true;
    log("overture query failed", { error: String(error) });
  }

  let candidatesPlaces = dedupePlaces(overturePlaces);
  let fromOsm = 0;
  if (overtureFailed || candidatesPlaces.length < search.targetCount) {
    try {
      const osmPlaces = await deps.osm.search(query, query.limit);
      const merged = dedupePlaces([...candidatesPlaces, ...osmPlaces]).slice(0, query.limit);
      fromOsm = merged.filter((place) => place.source === "osm").length;
      if (fromOsm > 0) sources.add("osm");
      progress = addEvent(
        progress,
        {
          step: "query_places",
          type: "source_topup",
          from: "overture",
          to: "osm",
          reason: overtureFailed ? "placesError" : "fewPlaces",
          params: { found: candidatesPlaces.length, target: search.targetCount, added: fromOsm },
        },
        now(),
      );
      candidatesPlaces = merged;
    } catch (error) {
      log("overpass failed", { error: String(error) });
      if (overtureFailed) return fail(SEARCH_ERROR_KEYS.placesUnavailable);
    }
  }

  const candidates: Candidate[] = candidatesPlaces.map((place) => {
    const urls = sortUrls(place.websites.concat(place.socials));
    const ownSite = urls.ownSite ? safeExternalUrl(urls.ownSite.url) : null;
    const nearest = nearestArea(place, query);
    return {
      place,
      ownSite,
      socials: toSocialLinks(urls.socials),
      distanceKm: nearest?.distanceKm ?? null,
      cityKey: nearest?.cityKey ?? null,
      checked: null,
      signals: [],
      pages: [],
      contacts: [],
      extracted: null,
      copyright: null,
    };
  });

  counters.placesFound = candidates.length;
  counters.placesWithWebsite = candidates.filter((candidate) => candidate.ownSite).length;
  counters.placesWithSocial = candidates.filter((candidate) => candidate.socials.length > 0).length;
  progress = finishStep(progress, "query_places", now(), {
    placesFound: counters.placesFound,
    placesWithWebsite: counters.placesWithWebsite,
    placesWithSocial: counters.placesWithSocial,
    fromOsm,
  });

  if (candidates.length === 0) {
    progress = closeProgress(progress, now(), "skipped");
    await persist({ status: "completed", errorKey: SEARCH_ERROR_KEYS.noPlaces, countsTowardCap: false, endedAt: now() });
    return { status: "completed", leadsNew: 0, leadsKnown: 0, errorKey: SEARCH_ERROR_KEYS.noPlaces };
  }

  // check_sites
  progress = startStep(progress, "check_sites", now());
  await persist();
  const siteCounts = { broken: 0, slow: 0, noHttps: 0 };
  await mapWithConcurrency(candidates, PSI_CONCURRENCY, async (candidate) => {
    if (candidate.ownSite) {
      candidate.checked = await checkSite(candidate.ownSite, { fetchPage: deps.fetchPage, probeLcp: deps.probeLcp });
      counters.sitesChecked++;
      counters.pagesFetched++;
    }
    candidate.signals = detectSignals({
      ownSite: candidate.ownSite,
      socials: candidate.socials,
      check: candidate.checked?.check ?? null,
    });
    for (const signal of candidate.signals) {
      if (signal.kind === "website_broken") siteCounts.broken++;
      if (signal.kind === "website_slow") siteCounts.slow++;
      if (signal.kind === "website_no_https") siteCounts.noHttps++;
    }
  });
  progress = finishStep(progress, "check_sites", now(), { sitesChecked: counters.sitesChecked, ...siteCounts });

  // read_sites: only the best candidates are read, the rest never reach a model
  const keep = Math.ceil(search.targetCount * READ_FACTOR);
  const ranked = [...candidates].sort((a, b) => preRank(b, icp.wantedSignals) - preRank(a, icp.wantedSignals)).slice(0, keep);
  const readable = ranked.filter((candidate) => candidate.checked?.home);
  progress = startStep(progress, "read_sites", now());
  progress = updateStep(progress, "read_sites", { pagesRead: 0, pagesPlanned: readable.length });
  await persist();

  let read = 0;
  for (const candidate of readable) {
    const home = candidate.checked?.home;
    if (!home) continue;
    candidate.pages.push({ url: home.url, text: home.text, html: home.html });
    for (const extra of pickPages(home.html, home.url, EXTRA_PAGES_PER_SITE)) {
      const page = await deps.fetchPage(extra);
      counters.pagesFetched++;
      if (page.ok) candidate.pages.push({ url: page.url, text: page.text, html: page.html });
    }
    candidate.contacts = findContacts(candidate.pages);
    const siteSocials = candidate.pages.flatMap((page) => findSocialLinks(page.html, page.url));
    candidate.socials = toSocialLinks([...candidate.socials.map((link) => ({ url: link.url, social: link.kind })), ...siteSocials]).filter(
      (link, index, all) => all.findIndex((other) => other.url === link.url) === index,
    );
    const copyright = findCopyrightExcerpt(home.text, EVIDENCE_EXCERPT_MAX);
    if (copyright) candidate.copyright = { ...copyright, url: home.url };
    read++;
    if (read % 5 === 0) {
      progress = updateStep(progress, "read_sites", { pagesRead: read });
      await persist();
    }
  }

  const scoreBatches = chunk(ranked, AI_BATCH_SIZE);
  // scoring is never cut: extraction gets what the budget leaves
  const extractBatches = chunk(readable, AI_BATCH_SIZE).slice(0, Math.max(0, budget - scoreBatches.length));
  try {
    for (const batch of extractBatches) {
      const result = await generate({
        chain: deps.chains.extract,
        schema: leadExtractionBatchSchema,
        instructions: EXTRACT_INSTRUCTIONS,
        prompt: buildExtractPrompt(batch.map((candidate, index) => ({ index, name: candidate.place.name, pages: candidate.pages }))),
      });
      trackAi(result, "read_sites");
      for (const company of result.output.companies) {
        const candidate = batch[company.index];
        if (!candidate) continue;
        const text = candidate.pages.map((page) => page.text).join("\n");
        candidate.extracted = {
          companyName: cleanText(company.companyName),
          neighbourhood: cleanText(company.neighbourhood),
          branchCount: company.branchCount,
          sizeCue: cleanText(company.sizeCue),
          copyrightYear: verifiedYear(company.copyrightYear, text),
        };
        const socialTarget = candidate.socials[0];
        if (company.onlySocialLinks && socialTarget && candidate.checked) {
          candidate.signals = detectSignals({
            ownSite: candidate.ownSite,
            socials: candidate.socials,
            check: candidate.checked.check,
            siteOnlyLinksSocial: socialTarget,
          });
        }
      }
    }
  } catch (error) {
    if (error instanceof AiQuotaError) {
      log("ai chain exhausted while reading", { attempts: error.attempts });
      return fail(SEARCH_ERROR_KEYS.aiQuota);
    }
    throw error;
  }
  progress = finishStep(progress, "read_sites", now(), { pagesRead: read });

  // score: known leads are counted, not scored again
  progress = startStep(progress, "score", now());
  await persist();
  const overtureIds = ranked.flatMap((candidate) => candidate.place.overtureId ?? []);
  const osmIds = ranked.flatMap((candidate) => candidate.place.osmId ?? []);
  const domains = ranked.flatMap((candidate) => (candidate.ownSite ? (normalizeDomain(candidate.ownSite) ?? []) : []));
  const matchers = [
    overtureIds.length ? inArray(leads.overtureId, overtureIds) : undefined,
    osmIds.length ? inArray(leads.osmId, osmIds) : undefined,
    domains.length ? inArray(leads.domain, domains) : undefined,
  ].filter((matcher) => matcher !== undefined);
  const existing = matchers.length
    ? await database
        .select({
          overtureId: leads.overtureId,
          osmId: leads.osmId,
          domain: leads.domain,
          companyName: leads.companyName,
          neighbourhood: leads.neighbourhood,
          locality: leads.locality,
          cityKey: leads.cityKey,
          score: leads.score,
        })
        .from(leads)
        .where(and(eq(leads.userId, userId), or(...matchers)))
    : [];
  const knownLead = (candidate: Candidate) => {
    const domain = candidate.ownSite ? normalizeDomain(candidate.ownSite) : null;
    return existing.find(
      (lead) =>
        (candidate.place.overtureId && lead.overtureId === candidate.place.overtureId) ||
        (candidate.place.osmId !== null && lead.osmId === candidate.place.osmId) ||
        (domain && lead.domain === domain),
    );
  };

  const fresh: Candidate[] = [];
  for (const candidate of ranked) {
    const known = knownLead(candidate);
    if (!known) {
      fresh.push(candidate);
      continue;
    }
    counters.leadsKnown++;
    found.push({
      name: known.companyName,
      neighbourhood: known.neighbourhood,
      locality: known.locality,
      cityKey: known.cityKey,
      score: known.score,
      topSignal: topSignal(candidate.signals),
      isNew: false,
    });
  }

  let scored = 0;
  try {
    for (const batch of chunk(fresh, AI_BATCH_SIZE)) {
      if (counters.leadsNew >= search.targetCount) break;
      const result = await generate({
        chain: deps.chains.score,
        schema: leadScoreBatchSchema,
        instructions: SCORE_INSTRUCTIONS,
        prompt: buildScorePrompt(
          icp,
          batch.map((candidate, index) => ({
            index,
            name: candidate.extracted?.companyName || candidate.place.name,
            category: candidate.place.category,
            categoryMatch: candidate.place.categoryMatch,
            place: placeLabel({
              neighbourhood: candidate.extracted?.neighbourhood || null,
              locality: candidate.place.locality,
              cityKey: candidate.cityKey,
            }),
            branchCount: candidate.extracted?.branchCount ?? 0,
            sizeCue: candidate.extracted?.sizeCue ?? "",
            signals: candidate.signals.map((signal) => signal.kind),
          })),
        ),
      });
      trackAi(result, "score");
      await saveBatch(batch, result.output.leads);
      scored += batch.length;
      progress = updateStep(progress, "score", { scored });
      await persist();
    }
  } catch (error) {
    if (error instanceof AiQuotaError) {
      log("ai chain exhausted while scoring", { attempts: error.attempts });
      return fail(SEARCH_ERROR_KEYS.aiQuota);
    }
    throw error;
  }
  progress = finishStep(progress, "score", now(), { scored });

  // save
  progress = startStep(progress, "save", now());
  counters.leadsFound = counters.leadsNew + counters.leadsKnown;
  const [{ total } = { total: 0 }] = await database
    .select({ total: sql<number>`count(*)::int` })
    .from(leads)
    .where(eq(leads.userId, userId));
  progress = finishStep(progress, "save", now(), { existingLeads: Math.max(0, total - counters.leadsNew) });
  if (wantsDeepSearch(progress)) await handOffDeepSearch();
  await persist({ status: "completed", endedAt: now(), countsTowardCap: counters.leadsFound > 0 });
  return { status: "completed", leadsNew: counters.leadsNew, leadsKnown: counters.leadsKnown, errorKey: null };

  // the deep search runs in its own task and is followed on its own page; this step only starts it
  async function handOffDeepSearch() {
    progress = startStep(progress, "deep_search", now());
    // a search the user canceled matches no row: its deep batch never starts
    if (!(await persist())) return;
    const skip = (reason: string) => {
      progress = finishStep(progress, "deep_search", now(), { reason }, "skipped");
    };
    if (!deps.deepSearch) return skip("startFailed");
    try {
      const remaining = await deps.deepSearch.remaining();
      const ownLeads = await database.query.leads.findMany({
        where: and(eq(leads.userId, userId), eq(leads.searchId, searchId)),
        columns: { id: true, score: true, createdAt: true },
      });
      if (ownLeads.length === 0) return skip("noLeads");
      const best = pickBest(ownLeads, new Set(), Math.min(DEEP_BATCH_MAX, remaining.count));
      if (best.length === 0) return skip(remaining.blockedBy ?? "userCap");
      const started = await deps.deepSearch.start(best.map((lead) => lead.id));
      if ("refused" in started) return skip(started.refused);
      progress = finishStep(progress, "deep_search", now(), { batchId: started.batchId, count: best.length });
    } catch (error) {
      warn("deep search not started", { error: String(error) });
      skip("startFailed");
    }
  }

  async function saveBatch(batch: Candidate[], results: LeadScoreBatch["leads"]) {
    const seen = new Set<number>();
    const rows = results.flatMap((result) => {
      const candidate = batch[result.index];
      if (!candidate || seen.has(result.index) || counters.leadsNew + seen.size >= targetCount) return [];
      seen.add(result.index);
      const need = needScore(candidate.signals, icp.wantedSignals);
      const fit = fitScore({
        ...listingOf(candidate.place, candidate.contacts),
        categoryMatch: candidate.place.categoryMatch,
        distanceKm: candidate.distanceKm,
        radiusKm: icp.radiusKm,
        hasNotes: Boolean(icp.excludes?.trim()),
        verdicts: { sector: result.sector, size: result.size, notes: result.notes },
      });
      const sourceContacts = candidate.contacts;
      const domain = candidate.checked && candidate.ownSite ? normalizeDomain(candidate.ownSite) : null;
      return [
        {
          candidate,
          need,
          row: {
            userId,
            searchId,
            icpId,
            source: candidate.place.source,
            overtureId: candidate.place.overtureId,
            osmType: candidate.place.osmType,
            osmId: candidate.place.osmId,
            companyName: cleanText(candidate.extracted?.companyName || candidate.place.name).slice(0, 200),
            category: candidate.place.category,
            address: candidate.place.address ? cleanText(candidate.place.address) : null,
            locality: candidate.place.locality ? cleanText(candidate.place.locality) : null,
            lat: candidate.place.lat,
            lon: candidate.place.lon,
            phones: [...new Set([...candidate.place.phones, ...sourceContacts.filter((c) => c.kind === "phone").map((c) => c.value)])].slice(0, 6),
            emails: [...new Set([...candidate.place.emails, ...sourceContacts.filter((c) => c.kind === "email").map((c) => c.value)])].slice(0, 6),
            website: candidate.ownSite,
            domain,
            socialLinks: candidate.socials.slice(0, 8),
            sourceConfidence: candidate.place.confidence,
            sourceUpdatedAt: candidate.place.updatedAt,
            siteContacts: sourceContacts,
            neighbourhood: candidate.extracted?.neighbourhood || null,
            cityKey: candidate.cityKey,
            fitScore: fit.total,
            needScore: need.total,
            score: fit.total + need.total,
            scoreReason: cleanText(result.reason).slice(0, 600) || null,
            fitCriteria: fit.criteria,
          },
        },
      ];
    });
    if (rows.length === 0) return;

    // a unique index catches a lead another search saved meanwhile: it is skipped, not an error
    const inserted = await database
      .insert(leads)
      .values(rows.map(({ row }) => row))
      .onConflictDoNothing()
      .returning({ id: leads.id, overtureId: leads.overtureId, osmId: leads.osmId, companyName: leads.companyName });

    const fetchedAt = now();
    const signalRows: (typeof leadSignals.$inferInsert)[] = [];
    const evidenceRows: (typeof leadEvidence.$inferInsert)[] = [];
    for (const lead of inserted) {
      const match = rows.find(
        ({ row }) => (row.overtureId !== null && row.overtureId === lead.overtureId) || (row.osmId !== null && row.osmId === lead.osmId),
      );
      if (!match) continue;
      const { candidate, need, row } = match;
      counters.leadsNew++;
      for (const signal of candidate.signals) {
        signalRows.push({
          userId,
          leadId: lead.id,
          kind: signal.kind,
          points: need.points[signal.kind] ?? 0,
          sourceKind: signal.sourceKind,
          params: signal.params,
          summaryKey: signal.summaryKey,
          summaryParams: signal.summaryParams,
          url: safeExternalUrl(signal.url),
          detectedAt: fetchedAt,
        });
        signalCounts[signal.kind] = (signalCounts[signal.kind] ?? 0) + 1;
      }
      if (candidate.copyright) {
        evidenceRows.push({
          userId,
          leadId: lead.id,
          url: candidate.copyright.url,
          excerpt: cleanText(candidate.copyright.excerpt).slice(0, EVIDENCE_EXCERPT_MAX),
          highlight: candidate.copyright.highlight,
          fetchedAt,
        });
      }
      found.push({
        name: row.companyName,
        neighbourhood: row.neighbourhood,
        locality: row.locality,
        cityKey: row.cityKey,
        score: row.score,
        topSignal: topSignal(candidate.signals),
        isNew: true,
      });
    }
    if (signalRows.length) await database.insert(leadSignals).values(signalRows).onConflictDoNothing();
    if (evidenceRows.length) await database.insert(leadEvidence).values(evidenceRows);
    // the first line of each lead's history: which search found it. The leads above are saved already,
    // outside any transaction, so a lost history line must not fail the search
    if (inserted.length) {
      try {
        await database
          .insert(leadEvents)
          .values(inserted.map((lead) => ({ userId, leadId: lead.id, type: "found" as const, searchId, createdAt: fetchedAt })));
      } catch (error) {
        warn("found events not written", { searchId, count: inserted.length, error: String(error) });
      }
    }
  }
};

