// the public demo account's data, built in memory so a test can check every row before the seed writes it.
// Everything is invented: .example domains, +212 5 00 00 00 xx numbers, social handles that point nowhere
import { haversineKm } from "@/lib/geo";
import { type CityKey, getCity } from "@/lib/morocco-cities";
import { scoreFindings } from "@/modules/agent/server/deep/findings";
import { type DetectedSignal, detectSignals, type SiteCheck } from "@/modules/agent/server/lib/site-signals";
import { DEMO_REPLAY_BATCH_ID, type DeepFindingKey, findingSignal } from "@/modules/deep-search/constants";
import type { DeepStep, ReplayFile } from "@/modules/deep-search/schemas";
import { ICP_SECTORS, type NeedSignalKey, type SectorKey } from "@/modules/icps/constants";
import { fitScore } from "@/modules/icps/lib/fit-score";
import { needScore } from "@/modules/icps/lib/need-score";
import type { IcpSnapshot, SearchProgress } from "@/modules/lead-searches/schemas";
import type { FitVerdict, LeadStatus, SocialKind } from "@/modules/leads/constants";
import { FICTITIOUS_OVERTURE_PREFIX } from "@/modules/leads/lib/fictitious";
import type { CallStep } from "@/modules/outreach/schemas";

import type {
  businessProfiles,
  deepAnalyses,
  icps,
  leadEvents,
  leadEvidence,
  leads,
  leadSearches,
  leadSignals,
  outreachDrafts,
} from "./schema";

export const DEMO_USER_ID = "demo-user";
export const DEMO_USER_NAME = "Compte démo";
export const DEMO_REPLAY_ANALYSIS_ID = "demo-deep-replay";
// every demo domain sits under the reserved .example name, which never resolves (RFC 2606)
export const DEMO_DOMAIN_SUFFIX = ".example";

const HOUR = 3_600_000;
const DAY = 24 * HOUR;

type Kind = "own" | "own_slow" | "own_broken" | "own_http" | "facebook" | "instagram" | "whatsapp" | "none";

interface PlaceSpec {
  name: string;
  category: string;
  locality: string;
}

interface IcpSpec {
  id: string;
  name: string;
  sectors: SectorKey[];
  cities: CityKey[];
  radiusKm: number;
  targetSize: IcpSnapshot["targetSize"];
  wantedSignals: NeedSignalKey[];
  aiSignals: boolean;
  excludes: string | null;
  origin: "manual" | "ai";
}

const ALL_SIGNALS: NeedSignalKey[] = ["website_missing", "website_broken", "website_slow", "website_no_https", "social_only"];

const ICP_RESTAURANTS: IcpSpec = {
  id: "demo-icp-restaurants",
  name: "Restaurants sans site, Casablanca",
  sectors: ["restaurant", "cafe", "fast_food"],
  cities: ["casablanca"],
  radiusKm: 10,
  targetSize: "independent",
  wantedSignals: ["website_missing", "website_broken", "website_slow", "social_only"],
  aiSignals: true,
  excludes: "Restaurants indépendants avec une clientèle de quartier. Exclure les chaînes et les restaurants d’hôtels.",
  origin: "ai",
};

const ICP_CAFES: IcpSpec = {
  id: "demo-icp-cafes",
  name: "Cafés et salons de thé, Casablanca",
  sectors: ["cafe"],
  cities: ["casablanca"],
  radiusKm: 15,
  targetSize: "any",
  wantedSignals: ALL_SIGNALS,
  aiSignals: false,
  excludes: null,
  origin: "manual",
};

const ICP_BEAUTY: IcpSpec = {
  id: "demo-icp-beaute",
  name: "Salons de coiffure et de beauté, Rabat",
  sectors: ["hairdresser"],
  cities: ["rabat"],
  radiusKm: 12,
  targetSize: "independent",
  wantedSignals: ["website_missing", "social_only"],
  aiSignals: true,
  excludes: "Pas les franchises.",
  origin: "ai",
};

const ICPS = [ICP_RESTAURANTS, ICP_CAFES, ICP_BEAUTY];

const RESTAURANTS: PlaceSpec[] = [
  { name: "Restaurant Dar Zellige", category: "restaurant", locality: "Maârif" },
  { name: "Le Petit Comptoir de Gauthier", category: "restaurant", locality: "Gauthier" },
  { name: "Tajine et Braise", category: "restaurant", locality: "Derb Sultan" },
  { name: "Brasserie du Parc Isesco", category: "restaurant", locality: "Centre-ville" },
  { name: "Snack Al Fourat", category: "fast_food_restaurant", locality: "Hay Mohammadi" },
  { name: "La Table de Racine", category: "restaurant", locality: "Racine" },
  { name: "Poissonnerie-Grill Al Bahr", category: "restaurant", locality: "Aïn Diab" },
  { name: "Riad Saveurs Habous", category: "restaurant", locality: "Habous" },
  { name: "Burger Atlas Bourgogne", category: "fast_food_restaurant", locality: "Bourgogne" },
  { name: "Chez Mi Zohra", category: "restaurant", locality: "Oasis" },
  { name: "Pasta Nostra Palmier", category: "restaurant", locality: "Palmier" },
  { name: "Le Bistrot des Arènes", category: "casual_eatery", locality: "Maârif" },
  { name: "Grillades Sidi Maârouf", category: "restaurant", locality: "Sidi Maârouf" },
  { name: "Sushi Corniche Lab", category: "restaurant", locality: "Corniche" },
  { name: "Tacos Belvédère", category: "fast_food_restaurant", locality: "Belvédère" },
  { name: "Restaurant Lalla Mina", category: "restaurant", locality: "Mers Sultan" },
  { name: "Le Jardin d’Anfa", category: "restaurant", locality: "Anfa" },
  { name: "Harira Express", category: "fast_food_restaurant", locality: "CIL" },
  { name: "Brochettes Californie", category: "restaurant", locality: "Californie" },
  { name: "La Cantine du Twin", category: "casual_eatery", locality: "Maârif" },
  { name: "Restaurant Les Deux Palmiers", category: "restaurant", locality: "Hay Hassani" },
  { name: "Pizzeria Bella Oasis", category: "restaurant", locality: "Oasis" },
  { name: "Couscous du Vendredi", category: "restaurant", locality: "Derb Ghallef" },
  { name: "Wok Racine", category: "restaurant", locality: "Racine" },
  { name: "Le Comptoir Andalou", category: "restaurant", locality: "Gauthier" },
  { name: "Restaurant Nour El Bahr", category: "restaurant", locality: "Aïn Sebaâ" },
  { name: "Sandwicherie Zerktouni", category: "sandwich_shop", locality: "Gauthier" },
  { name: "Restaurant Familial Belle Vue", category: "restaurant", locality: "Belvédère" },
];

const CAFES: PlaceSpec[] = [
  { name: "Café Bloom", category: "cafe", locality: "Maârif" },
  { name: "Torréfaction Amal", category: "coffee_shop", locality: "Derb Sultan" },
  { name: "Moka Station", category: "coffee_shop", locality: "Anfa" },
  { name: "Salon de thé Dar Atay", category: "tea_room", locality: "Habous" },
  { name: "Café de la Corniche Bleue", category: "cafe", locality: "Corniche" },
  { name: "Café Les Jacarandas", category: "cafe", locality: "Bourgogne" },
  { name: "Le Petit Noir Racine", category: "coffee_shop", locality: "Racine" },
  { name: "Café Mers Sultan", category: "cafe", locality: "Mers Sultan" },
  { name: "Café Oasis Verte", category: "cafe", locality: "Oasis" },
  { name: "Salon de thé Lalla Kenza", category: "tea_room", locality: "Palmier" },
  { name: "Café du Square", category: "cafe", locality: "Centre-ville" },
  { name: "Café Belvédère Express", category: "cafe", locality: "Belvédère" },
  { name: "Café Cinéma Rialto Bis", category: "cafe", locality: "Centre-ville" },
  { name: "Café Al Andalous", category: "cafe", locality: "Hay Hassani" },
  { name: "Café Sidi Belyout", category: "cafe", locality: "Sidi Belyout" },
  { name: "Café Tramway Ligne 1", category: "cafe", locality: "Maârif" },
  { name: "Café Les Orangers", category: "cafe", locality: "Californie" },
  { name: "Café Bab Anfa", category: "cafe", locality: "Anfa" },
];

const BEAUTY: PlaceSpec[] = [
  { name: "Salon Yasmine Coiffure", category: "hair_salon", locality: "Agdal" },
  { name: "Institut Argane Beauté", category: "beauty_salon", locality: "Hassan" },
  { name: "Barbier de l’Océan", category: "barber", locality: "Océan" },
  { name: "Salon Lina Hay Riad", category: "hair_salon", locality: "Hay Riad" },
  { name: "Coiffure Souissi", category: "hair_salon", locality: "Souissi" },
  { name: "Hammam et Beauté Médina", category: "beauty_salon", locality: "Médina" },
  { name: "Studio Boucles d’Or", category: "hair_salon", locality: "Agdal" },
  { name: "Salon Nour Akkari", category: "hair_salon", locality: "Akkari" },
  { name: "Barber Shop Diour Jamaâ", category: "barber", locality: "Diour Jamaâ" },
  { name: "Salon Rose des Sables", category: "beauty_salon", locality: "Hay Riad" },
  { name: "Coiffure Mixte L’Atelier", category: "hair_salon", locality: "Hassan" },
  { name: "Salon Amira Orangers", category: "hair_salon", locality: "Les Orangers" },
  { name: "Beauté Kasbah Oudayas", category: "beauty_salon", locality: "Oudayas" },
  { name: "Salon Lalla Ghita", category: "hair_salon", locality: "Océan" },
  { name: "Coiffure Takaddoum", category: "hair_salon", locality: "Takaddoum" },
  { name: "Salon Zineb Mabella", category: "hair_salon", locality: "Mabella" },
];

const BEST: PlaceSpec[] = [
  { name: "Brasserie Al Warda", category: "restaurant", locality: "Maârif" },
  { name: "Restaurant Le Fennec", category: "restaurant", locality: "Gauthier" },
  { name: "Snack Rif Express", category: "fast_food_restaurant", locality: "Derb Omar" },
  { name: "Restaurant Baba Ghanouj", category: "restaurant", locality: "Bourgogne" },
  { name: "Grill House Anfa Supérieur", category: "restaurant", locality: "Anfa" },
  { name: "Le Petit Fès", category: "restaurant", locality: "Habous" },
  { name: "Restaurant La Kasbah Bleue", category: "restaurant", locality: "Oasis" },
  { name: "Fish & Grill Port", category: "restaurant", locality: "Port" },
  { name: "Snack Chez Brahim", category: "fast_food_restaurant", locality: "Hay Mohammadi" },
  { name: "Restaurant Tanjia du Coin", category: "restaurant", locality: "Derb Sultan" },
  { name: "La Crêperie de Racine", category: "casual_eatery", locality: "Racine" },
  { name: "Restaurant Riad Zitoun", category: "restaurant", locality: "Médina" },
  { name: "Pita Corner Maârif", category: "fast_food_restaurant", locality: "Maârif" },
  { name: "Restaurant Lalla Fatna", category: "restaurant", locality: "CIL" },
  { name: "Restaurant Le Saïdi", category: "restaurant", locality: "Belvédère" },
  { name: "Bistrot Palmier", category: "casual_eatery", locality: "Palmier" },
  { name: "Restaurant Assilah Grill", category: "restaurant", locality: "Hay Hassani" },
];

// varied on purpose: every signal, every source and both site outcomes show up in each search
const KINDS: Kind[] = ["none", "facebook", "own_slow", "instagram", "own", "own_broken", "whatsapp", "own_http", "facebook", "none", "own_slow", "instagram"];
const STATUSES: LeadStatus[] = ["new", "new", "qualified", "new", "contacted", "new", "won", "lost", "new", "discarded", "qualified", "contacted"];
const SIZE_VERDICTS: FitVerdict[] = ["match", "unknown", "partial", "match", "unknown"];

const slug = (name: string) =>
  name
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");

const CITY_NAMES: Partial<Record<CityKey, string>> = { casablanca: "Casablanca", rabat: "Rabat" };

const pad = (value: number) => String(value).padStart(2, "0");
// +212 5 00 00 00 xx: a fixed-line shape no operator hands out
export const demoPhone = (index: number) => `+212 5 00 00 00 ${pad(index % 100)}`;

const siteCheck = (url: string, kind: Kind, index: number): SiteCheck | null => {
  if (kind === "own_broken") {
    const status = index % 2 === 0 ? 500 : 404;
    return { url, finalUrl: url, ok: false, failure: "httpError", status, https: true, elapsedMs: 900, lcpMs: null, lcpSource: null };
  }
  const lcpMs = kind === "own_slow" ? (index % 2 === 0 ? 6800 : 3400) : kind === "own_http" ? 2200 : 1500;
  return { url, finalUrl: url, ok: true, failure: null, status: 200, https: kind !== "own_http", elapsedMs: 800, lcpMs, lcpSource: "pagespeed" };
};

const socialsFor = (kind: Kind, handle: string, index: number): { kind: SocialKind; url: string }[] => {
  if (kind === "facebook") return [{ kind: "facebook", url: `https://www.facebook.com/demo-${handle}` }];
  if (kind === "instagram") return [{ kind: "instagram", url: `https://www.instagram.com/demo.${handle.replaceAll("-", ".")}` }];
  if (kind === "whatsapp") return [{ kind: "whatsapp", url: `https://wa.me/2125000000${pad(index % 100)}` }];
  if (kind === "own_slow" && index % 3 === 0) return [{ kind: "instagram", url: `https://www.instagram.com/demo.${handle.replaceAll("-", ".")}` }];
  return [];
};

const REASONS: Record<NeedSignalKey | "none", string> = {
  website_missing: "Indépendant de quartier, dans la zone visée. Aucun site connu : seul le téléphone de la fiche permet de le joindre.",
  social_only: "Sa page sur les réseaux fait office de vitrine : ni menu, ni horaires, ni réservation sur un site à lui.",
  website_broken: "Son site répond par une erreur : un client qui le cherche tombe sur une page cassée.",
  website_slow: "Son site met plusieurs secondes à s’afficher sur téléphone, là où la plupart des clients le cherchent.",
  website_no_https: "Son site n’a pas de HTTPS : le navigateur l’affiche « Non sécurisé » à chaque visite.",
  none: "Site correct et à jour : peu de besoin visible pour l’instant, à garder pour plus tard.",
};

interface SearchSpec {
  id: string;
  icp: IcpSpec;
  // how long ago, never today: the app-wide daily cap counts every account's searches of the day
  ageMs: number;
  status: "completed" | "failed";
  places: PlaceSpec[];
  osmFrom?: number;
  deepSearchBest?: boolean;
  providers: string[];
}

const SEARCHES: SearchSpec[] = [
  { id: "demo-search-restaurants", icp: ICP_RESTAURANTS, ageMs: 6 * DAY + 3 * HOUR, status: "completed", places: RESTAURANTS, providers: ["google"] },
  { id: "demo-search-cafes", icp: ICP_CAFES, ageMs: 4 * DAY + 5 * HOUR, status: "completed", places: CAFES, osmFrom: 12, providers: ["google", "groq"] },
  { id: "demo-search-failed", icp: ICP_CAFES, ageMs: 3 * DAY + 2 * HOUR, status: "failed", places: [], providers: [] },
  { id: "demo-search-beaute", icp: ICP_BEAUTY, ageMs: 2 * DAY + 4 * HOUR, status: "completed", places: BEAUTY, providers: ["google"] },
  { id: "demo-search-best", icp: ICP_RESTAURANTS, ageMs: 26 * HOUR, status: "completed", places: BEST, deepSearchBest: true, providers: ["google"] },
];

const snapshotOf = (icp: IcpSpec): IcpSnapshot => ({
  name: icp.name,
  sectors: icp.sectors,
  cities: icp.cities,
  radiusKm: icp.radiusKm,
  targetSize: icp.targetSize,
  wantedSignals: icp.wantedSignals,
  excludes: icp.excludes,
});

type LeadRow = typeof leads.$inferInsert & { id: string; createdAt: Date; score: number; needScore: number; fitScore: number };
type SignalRow = typeof leadSignals.$inferInsert & { id: string; kind: NeedSignalKey };

interface BuiltLead {
  row: LeadRow;
  signals: SignalRow[];
  found: DetectedSignal[];
  icp: IcpSpec;
}

const buildLead = (spec: PlaceSpec & { kind: Kind; status: LeadStatus; osm: boolean; domainOverride?: string }, search: SearchSpec, index: number, at: Date): BuiltLead => {
  const handle = slug(spec.name);
  const id = `demo-lead-${search.id.replace("demo-search-", "")}-${pad(index + 1)}`;
  const own = spec.kind.startsWith("own");
  const domain = own ? (spec.domainOverride ?? `${handle}${DEMO_DOMAIN_SUFFIX}`) : null;
  const website = domain ? `${spec.kind === "own_http" ? "http" : "https"}://${domain}` : null;
  const socialLinks = socialsFor(spec.kind, handle, index);
  const found = detectSignals({ ownSite: website, socials: socialLinks, check: website ? siteCheck(website, spec.kind, index) : null });
  const icp = search.icp;
  const need = needScore(found, icp.wantedSignals);
  const city = getCity(icp.cities[0] ?? "casablanca");
  const lat = (city?.lat ?? 33.5731) + (((index * 37) % 90) - 45) / 1000;
  const lon = (city?.lon ?? -7.5898) + (((index * 53) % 90) - 45) / 1000;
  const inSector = ICP_SECTORS.some(
    (sector) => icp.sectors.includes(sector.key) && (sector.overtureCategories as readonly string[]).includes(spec.category),
  );
  const fit = fitScore({
    hasPhone: spec.kind !== "instagram",
    hasEmail: own && index % 4 === 1,
    hasAddress: index % 3 !== 2,
    source: spec.osm ? "osm" : "overture",
    confidence: spec.osm ? null : 0.62 + ((index * 7) % 35) / 100,
    categoryMatch: inSector ? "primary" : "alternate",
    distanceKm: city ? haversineKm({ lat, lon }, city) : null,
    radiusKm: icp.radiusKm,
    hasNotes: Boolean(icp.excludes),
    verdicts: {
      sector: inSector ? (index % 11 === 0 ? "partial" : "match") : "partial",
      size: SIZE_VERDICTS[index % SIZE_VERDICTS.length] ?? "unknown",
      notes: icp.excludes ? (index % 7 === 0 ? "partial" : "match") : "unknown",
    },
  });
  const top = found.toSorted((a, b) => (need.points[b.kind] ?? 0) - (need.points[a.kind] ?? 0))[0]?.kind ?? "none";
  const row: LeadRow = {
    id,
    userId: DEMO_USER_ID,
    searchId: search.id,
    icpId: icp.id,
    source: spec.osm ? "osm" : "overture",
    overtureId: spec.osm ? null : `${FICTITIOUS_OVERTURE_PREFIX}${handle}`,
    osmType: spec.osm ? "node" : null,
    // negative: OpenStreetMap ids are all positive, so the map link can never open a real object
    osmId: spec.osm ? -(1000 + index) : null,
    companyName: spec.name,
    category: spec.category,
    address: index % 3 !== 2 ? `${spec.locality}, ${CITY_NAMES[icp.cities[0] ?? "casablanca"] ?? "Casablanca"}` : null,
    locality: spec.locality,
    lat,
    lon,
    phones: spec.kind === "instagram" ? [] : [demoPhone(index + SEARCHES.indexOf(search) * 20)],
    emails: own && index % 4 === 1 && domain ? [`contact@${domain}`] : [],
    website,
    domain,
    socialLinks,
    sourceConfidence: spec.osm ? null : 0.62 + ((index * 7) % 35) / 100,
    sourceUpdatedAt: new Date(at.getTime() - (40 + index * 9) * DAY),
    siteContacts: own && index % 2 === 0 ? [{ kind: "phone", value: demoPhone(index + 50), url: website ?? "" }] : [],
    neighbourhood: spec.locality,
    cityKey: icp.cities[0] ?? "casablanca",
    fitScore: fit.total,
    needScore: need.total,
    score: fit.total + need.total,
    scoreReason: REASONS[top],
    fitCriteria: fit.criteria,
    status: spec.status,
    createdAt: at,
    updatedAt: at,
  };
  const signals = found.map((signal) => ({
    id: `${id}-${signal.kind}`,
    userId: DEMO_USER_ID,
    leadId: id,
    kind: signal.kind,
    points: need.points[signal.kind] ?? 0,
    sourceKind: signal.sourceKind,
    params: signal.params,
    summaryKey: signal.summaryKey,
    summaryParams: signal.summaryParams,
    url: signal.url,
    detectedAt: at,
  }));
  return { row, signals, found, icp };
};

const doneProgress = (at: Date, search: SearchSpec, counts: { found: number; withSite: number; withSocial: number; fromOsm: number }, batchId: string | null): SearchProgress => {
  const iso = at.toISOString();
  const params: Record<string, SearchProgress["steps"][number]["params"]> = {
    prepare: { categories: search.icp.sectors.length * 2, radiusKm: search.icp.radiusKm },
    query_places: { placesFound: counts.found + 14, placesWithWebsite: counts.withSite + 5, placesWithSocial: counts.withSocial + 3, fromOsm: counts.fromOsm },
    check_sites: { sitesChecked: counts.withSite + 5, broken: 2, slow: 4, noHttps: 2 },
    read_sites: { pagesRead: 18, pagesPlanned: 20 },
    score: { scored: counts.found },
    save: { existingLeads: 0 },
  };
  const steps: SearchProgress["steps"] = (["prepare", "query_places", "check_sites", "read_sites", "score", "save"] as const).map((key) => ({
    key,
    status: "done",
    startedAt: iso,
    endedAt: iso,
    params: params[key] ?? {},
  }));
  if (batchId) steps.push({ key: "deep_search", status: "done", startedAt: iso, endedAt: iso, params: { batchId, count: 2 } });
  return {
    steps,
    events: counts.fromOsm
      ? [{ at: iso, step: "query_places", type: "source_topup", from: "overture", to: "osm", reason: "fewPlaces", params: { found: counts.found - counts.fromOsm, target: 20, added: counts.fromOsm } }]
      : [],
  };
};

const FAILED_PROGRESS: SearchProgress = {
  steps: [
    { key: "prepare", status: "done", params: { categories: 2, radiusKm: 15 } },
    { key: "query_places", status: "failed", params: {} },
    ...(["check_sites", "read_sites", "score", "save"] as const).map((key) => ({ key, status: "skipped" as const, params: {} })),
  ],
  events: [],
};

const SIGNAL_FR: Record<NeedSignalKey | "none", string> = {
  website_missing: "nous n’avons trouvé aucun site à votre nom, seulement votre numéro",
  social_only: "votre page sur les réseaux fait office de site, sans menu ni horaires faciles à trouver",
  website_broken: "votre site affiche une erreur quand on l’ouvre",
  website_slow: "votre site met plusieurs secondes à s’ouvrir sur téléphone",
  website_no_https: "votre site s’affiche « Non sécurisé » dans le navigateur",
  none: "votre site pourrait mieux présenter ce que vous proposez",
};

const SIGNAL_DARIJA: Record<NeedSignalKey | "none", string> = {
  website_missing: "ma l9ina hta site b smitkom, ghir numero dyal telephone",
  social_only: "page dyalkom f les réseaux hiya li katkhdem bhal site, bla menu w bla les horaires",
  website_broken: "site dyalkom kaybyen erreur mlli kanhelloh",
  website_slow: "site dyalkom kayt3tel bzaf bach yt7el f telephone",
  website_no_https: "site dyalkom kaybyen « Non sécurisé » f navigateur",
  none: "site dyalkom y9der ybyen mzyan chno katdirou",
};

type Combo = { channel: "email" | "whatsapp" | "call"; language: "fr" | "darija_latin" };
const COMBOS: Combo[] = [
  { channel: "email", language: "fr" },
  { channel: "whatsapp", language: "darija_latin" },
  { channel: "call", language: "fr" },
  { channel: "whatsapp", language: "fr" },
  { channel: "email", language: "darija_latin" },
  { channel: "call", language: "darija_latin" },
];

const draftContent = (combo: Combo, name: string, top: NeedSignalKey | "none") => {
  const fr = SIGNAL_FR[top];
  const darija = SIGNAL_DARIJA[top];
  if (combo.channel === "email" && combo.language === "fr") {
    return {
      subject: `${name} : votre vitrine en ligne`,
      body: `Bonjour,\n\nJe vous écris de la part de Studio Nakhla, une agence web à Casablanca. En préparant une liste d’adresses du quartier, nous avons vu que ${fr}.\n\nNous faisons des sites simples, rapides sur téléphone, avec votre menu, vos horaires et un bouton pour réserver. Auriez-vous dix minutes cette semaine pour en parler ?\n\nBien à vous,\nStudio Nakhla`,
      steps: null,
    };
  }
  if (combo.channel === "email") {
    return {
      subject: `${name} : site dyalkom`,
      body: `Salam,\n\nM3akom Studio Nakhla, agence web f Casa. Chefna bli ${darija}.\n\nKandirou sites sahlin, kayt7lou dghya f telephone, fihom menu, les horaires w bouton dyal réservation. Wach 3ndkom 10 d9aye9 had simana bach nhdro ?\n\nStudio Nakhla`,
      steps: null,
    };
  }
  if (combo.channel === "whatsapp" && combo.language === "fr") {
    return { subject: null, body: `Bonjour, ici Studio Nakhla, agence web à Casablanca. En cherchant ${name} en ligne, nous avons vu que ${fr}. Je peux vous montrer en cinq minutes ce qu’on ferait à la place ?`, steps: null };
  }
  if (combo.channel === "whatsapp") {
    return { subject: null, body: `Salam, m3akom Studio Nakhla, agence web f Casa. Chefna bli ${darija}. Wach n9der nwerrikom f 5 d9aye9 chno n9dro ndirou ?`, steps: null };
  }
  const steps: CallStep[] =
    combo.language === "fr"
      ? [
          { kind: "opening", line: "Bonjour, ici Studio Nakhla, une agence web à Casablanca. Pourrais-je parler au gérant, s’il vous plaît ?" },
          { kind: "finding", line: `En vous cherchant en ligne, nous avons vu que ${fr}.` },
          { kind: "question", line: "Aujourd’hui, vos nouveaux clients vous trouvent surtout comment ?" },
          { kind: "offer", line: "Nous faisons des sites simples, avec le menu et les horaires, rapides sur téléphone. Je peux vous envoyer deux exemples." },
          { kind: "objection", line: "Si vous avez déjà un prestataire, je vous envoie le constat par WhatsApp pour qu’il le voie." },
        ]
      : [
          { kind: "opening", line: "Salam, m3akom Studio Nakhla, agence web f Casa. Wach n9der nhder m3a l mol l7anout ?" },
          { kind: "finding", line: `Mlli 9elbna 3likom f internet, chefna bli ${darija}.` },
          { kind: "question", line: "Daba les clients jdad kayl9awkom kifach ?" },
          { kind: "offer", line: "Kandirou sites sahlin, fihom menu w les horaires, w kayt7lou dghya. N9der nsiftlkom jouj exemples." },
          { kind: "objection", line: "Ila 3ndkom chi wa7ed kaykhdem m3akom, nsiftlkom l constat f WhatsApp bach ychoufo." },
        ];
  return { subject: null, body: null, steps };
};

export interface DemoData {
  profile: typeof businessProfiles.$inferInsert;
  icps: (typeof icps.$inferInsert)[];
  searches: (typeof leadSearches.$inferInsert)[];
  leads: LeadRow[];
  signals: SignalRow[];
  evidence: (typeof leadEvidence.$inferInsert)[];
  events: (typeof leadEvents.$inferInsert)[];
  drafts: (typeof outreachDrafts.$inferInsert)[];
  analyses: (typeof deepAnalyses.$inferInsert)[];
}

// the recorded analysis, its findings scored against the demo lead as a real run would
const replayAnalysis = (replay: ReplayFile, lead: BuiltLead, startedAt: Date) => {
  const findingSteps = replay.steps.filter((step) => step.kind === "finding");
  const findings = findingSteps.map((step) => ({ key: step.messageKey as DeepFindingKey }));
  const scored = scoreFindings(
    lead.signals.map((signal) => ({ id: signal.id, kind: signal.kind, params: signal.params ?? {} })),
    findings,
    lead.icp.wantedSignals,
  );
  const scoreBefore = lead.row.score;
  const scoreAfter = lead.row.fitScore + scored.needAfter;
  const steps: DeepStep[] = replay.steps.map((step) => {
    if (step.kind === "finding") {
      const kind = findingSignal(step.messageKey as DeepFindingKey);
      const isNew = scored.added.some((signal) => signal.key === step.messageKey);
      return { ...step, params: { points: isNew && kind ? (scored.points[kind] ?? 0) : 0, counted: Boolean(kind) && !isNew } };
    }
    if (step.messageKey === "summary") return { ...step, params: { before: scoreBefore, after: scoreAfter } };
    return step;
  });
  return { scored, steps, scoreBefore, scoreAfter, startedAt };
};

export const buildDemoData = (now: Date, replay: ReplayFile): DemoData => {
  const builtBySearch = new Map<string, BuiltLead[]>();
  const searchRows: (typeof leadSearches.$inferInsert)[] = [];

  for (const search of SEARCHES) {
    const at = new Date(now.getTime() - search.ageMs);
    const specs = search.places.map((place, index) => ({
      ...place,
      kind: KINDS[(index + SEARCHES.indexOf(search)) % KINDS.length] ?? "none",
      status: STATUSES[(index * 5 + SEARCHES.indexOf(search)) % STATUSES.length] ?? "new",
      osm: search.osmFrom !== undefined && index >= search.osmFrom,
    }));
    if (search.deepSearchBest) {
      // the recorded restaurant leads the search it was analysed in
      specs.unshift({ name: replay.companyName, category: "restaurant", locality: "Maârif", kind: "own_slow", status: "qualified", osm: false, domainOverride: replay.domain } as (typeof specs)[number]);
    }
    const built = specs.map((spec, index) => buildLead(spec, search, index, new Date(at.getTime() + (4 + index) * 60_000)));
    builtBySearch.set(search.id, built);
  }

  const best = builtBySearch.get("demo-search-best") ?? [];
  const [recorded, ...others] = best;
  const second = others.toSorted((a, b) => b.row.score - a.row.score || a.row.id.localeCompare(b.row.id))[0];
  const bestSearch = SEARCHES.find((search) => search.deepSearchBest);
  const bestAt = new Date(now.getTime() - (bestSearch?.ageMs ?? DAY));
  const replayStart = new Date(bestAt.getTime() + 8 * 60_000);
  const recordedRun = recorded ? replayAnalysis(replay, recorded, replayStart) : null;

  const analyses: DemoData["analyses"] = [];
  const evidence: DemoData["evidence"] = [];
  const extraSignals: SignalRow[] = [];
  const events: DemoData["events"] = [];

  if (recorded && recordedRun) {
    const seconds = Math.round(replay.durationSeconds);
    analyses.push({
      id: DEMO_REPLAY_ANALYSIS_ID,
      userId: DEMO_USER_ID,
      leadId: recorded.row.id,
      searchId: "demo-search-best",
      batchId: DEMO_REPLAY_BATCH_ID,
      position: 0,
      status: "done",
      steps: recordedRun.steps,
      scoreBefore: recordedRun.scoreBefore,
      scoreAfter: recordedRun.scoreAfter,
      browserSeconds: seconds,
      pagesVisited: recordedRun.steps.filter((step) => step.kind === "navigate").length,
      aiRequests: 7,
      // the demo spent nothing: its analyses never count toward a cap
      countsTowardCap: false,
      startedAt: replayStart,
      endedAt: new Date(replayStart.getTime() + seconds * 1000),
      createdAt: replayStart,
    });
    for (const added of recordedRun.scored.added) {
      extraSignals.push({
        id: `${recorded.row.id}-deep-${added.kind}`,
        userId: DEMO_USER_ID,
        leadId: recorded.row.id,
        kind: added.kind,
        points: recordedRun.scored.points[added.kind] ?? 0,
        sourceKind: "deep_search",
        params: added.params,
        summaryKey: `signals.summary.deep.${added.key}`,
        summaryParams: {},
        url: `https://${replay.domain}/reservation`,
        detectedAt: replayStart,
      });
    }
    for (const finding of recordedRun.steps.filter((step) => step.kind === "finding")) {
      const kind = findingSignal(finding.messageKey as DeepFindingKey);
      evidence.push({
        id: `${DEMO_REPLAY_ANALYSIS_ID}-${finding.messageKey}`,
        userId: DEMO_USER_ID,
        leadId: recorded.row.id,
        signalId: kind ? (extraSignals.find((signal) => signal.kind === kind)?.id ?? recorded.signals.find((signal) => signal.kind === kind)?.id ?? null) : null,
        url: `https://${replay.domain}/reservation`,
        excerpt: "404. Page introuvable. Retour à l’accueil",
        highlight: "Page introuvable",
        fetchedAt: new Date(replayStart.getTime() + finding.at * 1000),
        findingKey: finding.messageKey,
        deepAnalysisId: DEMO_REPLAY_ANALYSIS_ID,
      });
    }
    recorded.row.needScore = recordedRun.scoreAfter - recorded.row.fitScore;
    recorded.row.score = recordedRun.scoreAfter;
    events.push({
      id: `${DEMO_REPLAY_ANALYSIS_ID}-done`,
      userId: DEMO_USER_ID,
      leadId: recorded.row.id,
      type: "deep_search_done",
      params: { scoreBefore: recordedRun.scoreBefore, scoreAfter: recordedRun.scoreAfter },
      createdAt: new Date(replayStart.getTime() + seconds * 1000),
    });
  }

  if (second) {
    const begin = new Date(replayStart.getTime() + 6 * 60_000);
    const host = second.row.domain ?? second.row.companyName;
    analyses.push({
      id: "demo-deep-second",
      userId: DEMO_USER_ID,
      leadId: second.row.id,
      searchId: "demo-search-best",
      batchId: DEMO_REPLAY_BATCH_ID,
      position: 1,
      status: "done",
      steps: [
        second.row.domain
          ? { at: 3, kind: "navigate", messageKey: "openSite", params: { host } }
          : { at: 3, kind: "check", messageKey: "contactListing", params: { phones: second.row.phones?.length ?? 0, socials: second.row.socialLinks?.length ?? 0 } },
        { at: 14, kind: "check", messageKey: second.row.domain ? "siteRead" : "socialNoWebsite", params: second.row.domain ? { problem: "none" } : { toVerify: true } },
        { at: 41, kind: "navigate", messageKey: "searchSocial", params: { query: `${second.row.companyName} Casablanca` } },
        { at: 63, kind: "navigate", messageKey: "openSocial", params: { network: "Facebook" } },
        { at: 79, kind: "check", messageKey: "socialRead", params: { activity: "active", toVerify: true } },
        { at: 96, kind: "check", messageKey: "summary", params: { before: second.row.score, after: second.row.score } },
      ],
      scoreBefore: second.row.score,
      scoreAfter: second.row.score,
      browserSeconds: 104,
      pagesVisited: 3,
      aiRequests: 5,
      countsTowardCap: false,
      startedAt: begin,
      endedAt: new Date(begin.getTime() + 104_000),
      createdAt: replayStart,
    });
    events.push({
      id: "demo-deep-second-done",
      userId: DEMO_USER_ID,
      leadId: second.row.id,
      type: "deep_search_done",
      params: { scoreBefore: second.row.score, scoreAfter: second.row.score },
      createdAt: new Date(begin.getTime() + 104_000),
    });
  }

  for (const search of SEARCHES) {
    const built = builtBySearch.get(search.id) ?? [];
    const at = new Date(now.getTime() - search.ageMs);
    const signalCounts: Partial<Record<NeedSignalKey, number>> = {};
    for (const lead of built) for (const signal of lead.signals) signalCounts[signal.kind] = (signalCounts[signal.kind] ?? 0) + 1;
    const counts = {
      found: built.length,
      withSite: built.filter((lead) => lead.row.website).length,
      withSocial: built.filter((lead) => (lead.row.socialLinks?.length ?? 0) > 0).length,
      fromOsm: built.filter((lead) => lead.row.source === "osm").length,
    };
    const failed = search.status === "failed";
    const index = SEARCHES.indexOf(search);
    searchRows.push({
      id: search.id,
      userId: DEMO_USER_ID,
      icpId: search.icp.id,
      icpSnapshot: snapshotOf(search.icp),
      sources: failed ? [] : counts.fromOsm ? ["overture", "osm"] : ["overture"],
      placesRelease: "2026-11-19.0",
      targetCount: 20,
      deepSearchBest: search.deepSearchBest ?? false,
      status: search.status,
      // nothing was spent: a demo search never counts toward a daily cap, the user's or the app's
      countsTowardCap: false,
      progress: failed ? FAILED_PROGRESS : doneProgress(at, search, counts, search.deepSearchBest ? DEMO_REPLAY_BATCH_ID : null),
      aiRequests: failed ? 0 : 6 + (index % 3),
      aiRequestBudget: 10,
      inputTokens: failed ? 0 : 16_400 + index * 1_350,
      outputTokens: failed ? 0 : 2_900 + index * 210,
      overpassRequests: counts.fromOsm ? 1 : 0,
      pagesFetched: failed ? 0 : 18 + index,
      sitesChecked: failed ? 0 : counts.withSite + 5,
      placesFound: failed ? 0 : counts.found + 14,
      placesWithWebsite: failed ? 0 : counts.withSite + 5,
      placesWithSocial: failed ? 0 : counts.withSocial + 3,
      leadsFound: counts.found,
      leadsNew: counts.found,
      leadsKnown: 0,
      signalCounts,
      providersUsed: search.providers,
      startedAt: at,
      endedAt: new Date(at.getTime() + (failed ? 40_000 : (4 + index % 3) * 60_000)),
      errorKey: failed ? "errors.searches.placesUnavailable" : null,
      createdAt: at,
      updatedAt: at,
    });
  }

  const allLeads = [...builtBySearch.values()].flat();

  for (const lead of allLeads) {
    events.push({ id: `${lead.row.id}-found`, userId: DEMO_USER_ID, leadId: lead.row.id, type: "found", searchId: lead.row.searchId, createdAt: lead.row.createdAt });
    if (lead.row.status !== "new") {
      events.push({
        id: `${lead.row.id}-status`,
        userId: DEMO_USER_ID,
        leadId: lead.row.id,
        type: "status_changed",
        fromStatus: "new",
        toStatus: lead.row.status,
        createdAt: new Date(lead.row.createdAt.getTime() + 20 * HOUR),
      });
    }
    if (lead.row.website) {
      const year = 2016 + (allLeads.indexOf(lead) % 6);
      evidence.push({
        id: `${lead.row.id}-evidence`,
        userId: DEMO_USER_ID,
        leadId: lead.row.id,
        url: lead.row.website,
        excerpt: `© ${year} ${lead.row.companyName}. Tous droits réservés. Réservations par téléphone uniquement.`,
        highlight: `© ${year}`,
        fetchedAt: lead.row.createdAt,
      });
    }
  }

  // drafts on ten leads, every channel in both languages, mostly on leads already worked
  const drafted = allLeads
    .filter((lead) => lead.row.status !== "discarded")
    .toSorted((a, b) => Number(b.row.status !== "new") - Number(a.row.status !== "new") || b.row.score - a.row.score || a.row.id.localeCompare(b.row.id))
    .slice(0, 10);
  const drafts: DemoData["drafts"] = [];
  drafted.forEach((lead, leadIndex) => {
    const combos = leadIndex === 0 ? COMBOS : [COMBOS[leadIndex % COMBOS.length], COMBOS[(leadIndex + 3) % COMBOS.length]].filter((combo): combo is Combo => !!combo);
    const top = lead.signals.toSorted((a, b) => (b.points ?? 0) - (a.points ?? 0))[0]?.kind ?? "none";
    for (const combo of combos) {
      const id = `${lead.row.id}-draft-${combo.channel}-${combo.language}`;
      const createdAt = new Date(lead.row.createdAt.getTime() + 3 * HOUR);
      drafts.push({
        id,
        userId: DEMO_USER_ID,
        leadId: lead.row.id,
        channel: combo.channel,
        language: combo.language,
        ...draftContent(combo, lead.row.companyName, top),
        signalIds: lead.signals.slice(0, 2).map((signal) => signal.id),
        status: "ready",
        provider: leadIndex % 4 === 3 ? "groq" : "google",
        createdAt,
        updatedAt: createdAt,
      });
      events.push({ id: `${id}-event`, userId: DEMO_USER_ID, leadId: lead.row.id, type: "draft_created", params: { channel: combo.channel, language: combo.language }, createdAt });
    }
  });

  const profileAt = new Date(now.getTime() - 8 * DAY);
  return {
    profile: {
      id: "demo-profile",
      userId: DEMO_USER_ID,
      websiteUrl: `https://studio-nakhla${DEMO_DOMAIN_SUFFIX}`,
      companyName: "Studio Nakhla",
      offer: "Sites vitrines, menus en ligne et réservation pour restaurants, cafés, salons et commerces de quartier.",
      currentCustomers: "Restaurants, cafés et salons indépendants de Casablanca et de Rabat.",
      strengths: ["Site livré en 10 jours", "Hébergement et maintenance compris", "Menu modifiable depuis le téléphone"],
      serviceArea: ["casablanca", "mohammedia", "rabat"],
      aiFields: ["offer", "currentCustomers"],
      sourcePages: [
        { url: `https://studio-nakhla${DEMO_DOMAIN_SUFFIX}/`, excerpt: "Votre restaurant en ligne en 10 jours, menu et réservation compris.", fetchedAt: profileAt.toISOString() },
        { url: `https://studio-nakhla${DEMO_DOMAIN_SUFFIX}/realisations`, excerpt: "Cafés, restaurants et salons de Casablanca et de Rabat.", fetchedAt: profileAt.toISOString() },
      ],
      draftStatus: "ready",
      draftedAt: profileAt,
      confirmedAt: profileAt,
      createdAt: profileAt,
      updatedAt: profileAt,
    },
    icps: [
      ...ICPS.map((icp, index) => ({
        ...icp,
        userId: DEMO_USER_ID,
        status: "active" as const,
        rationale: icp.origin === "ai" ? "Peu présents en ligne et nombreux dans votre zone : votre offre de site vitrine leur parle directement." : null,
        createdAt: new Date(profileAt.getTime() + (index + 1) * HOUR),
        updatedAt: new Date(profileAt.getTime() + (index + 1) * HOUR),
      })),
      {
        id: "demo-icp-suggest-cliniques",
        userId: DEMO_USER_ID,
        name: "Cabinets dentaires, Casablanca",
        sectors: ["medical"],
        cities: ["casablanca"],
        radiusKm: 10,
        targetSize: "independent",
        wantedSignals: ["website_missing", "website_slow", "website_no_https"],
        aiSignals: false,
        status: "suggested",
        origin: "ai",
        rationale: "Les patients cherchent un cabinet en ligne avant d’appeler, et beaucoup n’ont qu’une fiche sans site.",
        createdAt: new Date(profileAt.getTime() + 5 * HOUR),
        updatedAt: new Date(profileAt.getTime() + 5 * HOUR),
      },
    ],
    searches: searchRows,
    leads: allLeads.map((lead) => lead.row),
    signals: [...allLeads.flatMap((lead) => lead.signals), ...extraSignals],
    evidence,
    events,
    drafts,
    analyses,
  };
};
