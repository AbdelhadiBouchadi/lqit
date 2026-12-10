import { count } from "drizzle-orm";

import { db } from "@/database";
import { haversineKm } from "@/lib/geo";
import { getCity } from "@/lib/morocco-cities";
import { sortUrls } from "@/modules/agent/server/lib/classify-website";
import { type DetectedSignal, detectSignals, type SiteCheck } from "@/modules/agent/server/lib/site-signals";
import { ICP_SECTORS, NEED_SIGNAL_KEYS } from "@/modules/icps/constants";
import { fitScore } from "@/modules/icps/lib/fit-score";
import { needScore } from "@/modules/icps/lib/need-score";
import type { FitVerdict, LeadStatus } from "@/modules/leads/constants";
import type { IcpSnapshot, SearchProgress } from "@/modules/lead-searches/schemas";

import { businessProfiles, icps, leadSearches, leads, leadSignals, places } from "./schema";
import { SEED_PLACES, SEED_RELEASE } from "./seed-places";

const AT = (iso: string) => new Date(iso);

const ICPS = [
  {
    id: "seed-icp-nakhla-restaurants",
    name: "Restaurants sans site, Casablanca",
    sectors: ["restaurant", "cafe", "fast_food"],
    cities: ["casablanca"],
    radiusKm: 10,
    targetSize: "independent",
    wantedSignals: ["website_missing", "website_broken", "website_slow", "social_only"],
    aiSignals: true,
    excludes: "Restaurants indépendants avec une clientèle de quartier. Exclure les chaînes et les restaurants d’hôtels.",
    origin: "ai",
  },
  {
    id: "seed-icp-nakhla-cafes",
    name: "Cafés, Casablanca",
    sectors: ["cafe"],
    cities: ["casablanca"],
    radiusKm: 15,
    targetSize: "any",
    wantedSignals: [...NEED_SIGNAL_KEYS],
    aiSignals: false,
    excludes: null,
    origin: "manual",
  },
  {
    id: "seed-icp-nakhla-beaute",
    name: "Salons de beauté, Casablanca",
    sectors: ["hairdresser"],
    cities: ["casablanca"],
    radiusKm: 15,
    targetSize: "independent",
    wantedSignals: ["website_missing", "social_only"],
    aiSignals: true,
    excludes: "Pas les franchises.",
    origin: "ai",
  },
] as const;

const snapshotOf = (icp: (typeof ICPS)[number]): IcpSnapshot => ({
  name: icp.name,
  sectors: [...icp.sectors],
  cities: [...icp.cities],
  radiusKm: icp.radiusKm,
  targetSize: icp.targetSize,
  wantedSignals: [...icp.wantedSignals],
  excludes: icp.excludes,
});

const doneProgress = (at: Date, params: Partial<Record<string, SearchProgress["steps"][number]["params"]>>): SearchProgress => ({
  steps: (["prepare", "query_places", "check_sites", "read_sites", "score", "save"] as const).map((key) => ({
    key,
    status: "done",
    startedAt: at.toISOString(),
    endedAt: at.toISOString(),
    params: params[key] ?? {},
  })),
  events: [],
});

const socialsOf = (place: (typeof SEED_PLACES)[number]) =>
  sortUrls([...place.websites, ...place.socials]).socials.flatMap(({ url, social }) => (social ? [{ kind: social, url }] : []));

// a fixed spread of site checks: some broken, some slow in each band, the http ones without HTTPS
const siteCheckFor = (site: string, index: number): SiteCheck => {
  const broken = index % 4 === 0;
  const lcpMs = index % 3 === 0 ? 6800 : index % 3 === 1 ? 3100 : 1500;
  return {
    url: site,
    finalUrl: site,
    ok: !broken,
    failure: broken ? "httpError" : null,
    status: broken ? 500 : 200,
    https: site.startsWith("https:"),
    elapsedMs: 900,
    lcpMs: broken ? null : lcpMs,
    lcpSource: broken ? null : "pagespeed",
  };
};

const signalsFor = (place: (typeof SEED_PLACES)[number], index: number): DetectedSignal[] => {
  const site = place.websites.find((url) => url.includes(".test")) ?? null;
  return detectSignals({ ownSite: site, socials: socialsOf(place), check: site ? siteCheckFor(site, index) : null });
};

const SIZE_VERDICTS: FitVerdict[] = ["match", "unknown", "partial", "match", "unknown"];

const STATUSES: LeadStatus[] = ["new", "new", "new", "qualified", "contacted", "won", "lost", "discarded"];

// the design's searches for Studio Nakhla: two completed (one topped up by OSM) and one failed
export const seedStudioNakhla = async (userId: string) => {
  await db
    .insert(businessProfiles)
    .values({
      id: "seed-profile-nakhla",
      userId,
      companyName: "Studio Nakhla",
      offer: "Sites vitrines, menus en ligne et réservation pour restaurants, cafés et commerces de quartier.",
      currentCustomers: "Restaurants et cafés indépendants de Casablanca.",
      strengths: ["Site livré en 10 jours", "Hébergement et maintenance compris"],
      serviceArea: ["casablanca", "mohammedia"],
      draftStatus: "idle",
      confirmedAt: AT("2026-12-08T09:00:00Z"),
    })
    .onConflictDoNothing();

  await db
    .insert(icps)
    .values(ICPS.map((icp) => ({ ...icp, sectors: [...icp.sectors], cities: [...icp.cities], wantedSignals: [...icp.wantedSignals], userId, status: "active" as const })))
    .onConflictDoNothing();

  // fixture places only on an empty table: never mixed into a real import
  const [placeCount] = await db.select({ total: count() }).from(places);
  if ((placeCount?.total ?? 0) === 0) await db.insert(places).values(SEED_PLACES).onConflictDoNothing();

  const restaurants = ICPS[0];
  const searches = [
    {
      id: "seed-search-nakhla-1",
      icpId: restaurants.id,
      icpSnapshot: snapshotOf(restaurants),
      sources: ["overture" as const],
      status: "completed" as const,
      createdAt: AT("2026-12-09T10:42:00Z"),
      leadsFound: 24,
      leadsNew: 17,
      leadsKnown: 7,
      errorKey: null,
    },
    {
      id: "seed-search-nakhla-2",
      icpId: ICPS[1].id,
      icpSnapshot: snapshotOf(ICPS[1]),
      sources: [],
      status: "failed" as const,
      createdAt: AT("2026-12-09T15:05:00Z"),
      leadsFound: 0,
      leadsNew: 0,
      leadsKnown: 0,
      errorKey: "errors.searches.placesUnavailable",
    },
    {
      id: "seed-search-nakhla-3",
      icpId: ICPS[2].id,
      icpSnapshot: snapshotOf(ICPS[2]),
      sources: ["overture" as const, "osm" as const],
      status: "completed" as const,
      createdAt: AT("2026-12-10T08:20:00Z"),
      leadsFound: 9,
      leadsNew: 9,
      leadsKnown: 0,
      errorKey: null,
    },
  ];

  await db
    .insert(leadSearches)
    .values(
      searches.map((search, index) => ({
        ...search,
        userId,
        placesRelease: SEED_RELEASE,
        targetCount: 20,
        countsTowardCap: search.status !== "failed",
        aiRequests: search.status === "failed" ? 0 : 7 + index,
        aiRequestBudget: 10,
        pagesFetched: search.status === "failed" ? 0 : 52,
        sitesChecked: search.status === "failed" ? 0 : 31,
        placesFound: search.status === "failed" ? 0 : 58,
        placesWithWebsite: search.status === "failed" ? 0 : 31,
        placesWithSocial: search.status === "failed" ? 0 : 22,
        providersUsed: search.status === "failed" ? [] : ["google"],
        signalCounts: search.status === "failed" ? {} : { website_missing: 9, social_only: 6, website_slow: 4, website_broken: 3, website_no_https: 2 },
        startedAt: search.createdAt,
        endedAt: new Date(search.createdAt.getTime() + 5 * 60_000),
        progress: (search.status === "failed"
            ? {
                steps: [
                  { key: "prepare" as const, status: "done" as const, params: { categories: 4, radiusKm: 15 } },
                  { key: "query_places" as const, status: "failed" as const, params: {} },
                  ...(["check_sites", "read_sites", "score", "save"] as const).map((key) => ({ key, status: "skipped" as const, params: {} })),
                ],
                events: [],
              }
            : {
                ...doneProgress(search.createdAt, {
                  prepare: { categories: 6, radiusKm: restaurants.radiusKm },
                  query_places: { placesFound: 58, placesWithWebsite: 31, placesWithSocial: 22, fromOsm: index === 2 ? 6 : 0 },
                  check_sites: { sitesChecked: 31, broken: 4, slow: 9, noHttps: 6 },
                  read_sites: { pagesRead: 20, pagesPlanned: 20 },
                  score: { scored: 25 },
                  save: { existingLeads: 31 },
                }),
                events:
                  index === 2
                    ? [
                        {
                          at: search.createdAt.toISOString(),
                          step: "query_places" as const,
                          type: "source_topup" as const,
                          from: "overture",
                          to: "osm",
                          reason: "fewPlaces",
                          params: { found: 9, target: 20, added: 6 },
                        },
                      ]
                    : [],
              }) satisfies SearchProgress as SearchProgress,
      })),
    )
    .onConflictDoNothing();

  // ~40 leads across every status, score band and signal, from the fixture places
  const leadPlaces = SEED_PLACES.filter((place) => place.operatingStatus === "open" && place.confidence >= 0.5).slice(0, 40);
  const leadRows = leadPlaces.map((place, index) => {
    const found = signalsFor(place, index);
    const searchId = index < 31 ? "seed-search-nakhla-1" : "seed-search-nakhla-3";
    const icp = searchId === "seed-search-nakhla-1" ? restaurants : ICPS[2];
    const need = needScore(found, icp.wantedSignals);
    const inSector = ICP_SECTORS.some(
      (sector) => (icp.sectors as readonly string[]).includes(sector.key) && (sector.overtureCategories as readonly string[]).includes(place.basicCategory),
    );
    const casablanca = getCity("casablanca");
    const fit = fitScore({
      hasPhone: place.phones.length > 0,
      hasEmail: index % 6 === 1,
      hasAddress: index % 2 === 0,
      source: index >= 34 ? "osm" : "overture",
      confidence: place.confidence,
      categoryMatch: inSector ? "primary" : "alternate",
      distanceKm: casablanca ? haversineKm(place, casablanca) : null,
      radiusKm: icp.radiusKm,
      hasNotes: Boolean(icp.excludes),
      verdicts: {
        sector: inSector ? (index % 11 === 0 ? "partial" : "match") : "no_match",
        size: SIZE_VERDICTS[index % SIZE_VERDICTS.length] ?? "unknown",
        notes: index % 7 === 0 ? "partial" : "match",
      },
    });
    return {
      found,
      need,
      row: {
        id: `seed-lead-nakhla-${String(index + 1).padStart(2, "0")}`,
        userId,
        searchId,
        icpId: icp.id,
        source: index >= 34 ? ("osm" as const) : ("overture" as const),
        overtureId: index >= 34 ? null : place.id,
        osmType: index >= 34 ? "node" : null,
        osmId: index >= 34 ? 9_000_000_000 + index : null,
        companyName: place.name,
        category: place.basicCategory,
        locality: place.locality,
        lat: place.lat,
        lon: place.lon,
        phones: place.phones,
        website: place.websites.find((url) => url.includes(".test")) ?? null,
        domain: place.websites.find((url) => url.includes(".test"))?.replace(/^https?:\/\//, "").replace(/\/$/, "") ?? null,
        socialLinks: socialsOf(place),
        sourceConfidence: place.confidence,
        sourceUpdatedAt: place.sourceUpdatedAt,
        neighbourhood: place.locality,
        cityKey: "casablanca",
        fitScore: fit.total,
        needScore: need.total,
        score: fit.total + need.total,
        scoreReason:
          "Restaurant indépendant de quartier, dans la zone visée. Aucun site web connu : sa page Facebook fait office de vitrine.",
        fitCriteria: fit.criteria,
        status: STATUSES[index % STATUSES.length] ?? "new",
        createdAt: AT("2026-12-09T10:46:00Z"),
      },
    };
  });

  await db
    .insert(leads)
    .values(leadRows.map(({ row }) => row))
    .onConflictDoNothing();
  await db
    .insert(leadSignals)
    .values(
      leadRows.flatMap(({ row, found, need }) =>
        found.map((signal) => ({
          id: `${row.id}-${signal.kind}`,
          userId,
          leadId: row.id,
          kind: signal.kind,
          points: need.points[signal.kind] ?? 0,
          sourceKind: signal.sourceKind,
          params: signal.params,
          summaryKey: signal.summaryKey,
          summaryParams: signal.summaryParams,
          url: signal.url,
          detectedAt: row.createdAt,
        })),
      ),
    )
    .onConflictDoNothing();
};
