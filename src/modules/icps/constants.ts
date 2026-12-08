import type { Route } from "next";

export interface OsmTag {
  key: string;
  // null means «the key is present, any value» (opening_hours, website)
  value: string | null;
}

// the only sectors a profile or the AI may use; every tag is an OSM key=value Overpass can answer
export const ICP_SECTORS = [
  { key: "cafe", labelKey: "icps.sectors.cafe", tags: [{ key: "amenity", value: "cafe" }] },
  { key: "fast_food", labelKey: "icps.sectors.fastFood", tags: [{ key: "amenity", value: "fast_food" }] },
  { key: "restaurant", labelKey: "icps.sectors.restaurant", tags: [{ key: "amenity", value: "restaurant" }] },
  { key: "bakery", labelKey: "icps.sectors.bakery", tags: [{ key: "shop", value: "bakery" }] },
  { key: "pastry", labelKey: "icps.sectors.pastry", tags: [{ key: "shop", value: "pastry" }] },
  {
    key: "ice_cream",
    labelKey: "icps.sectors.iceCream",
    // shop=ice_cream is a rarer duplicate the wiki doesn't deprecate, so both are searched
    tags: [
      { key: "amenity", value: "ice_cream" },
      { key: "shop", value: "ice_cream" },
    ],
  },
  { key: "hotel", labelKey: "icps.sectors.hotel", tags: [{ key: "tourism", value: "hotel" }] },
  { key: "guest_house", labelKey: "icps.sectors.guestHouse", tags: [{ key: "tourism", value: "guest_house" }] },
  {
    key: "grocery",
    labelKey: "icps.sectors.grocery",
    tags: [
      { key: "shop", value: "supermarket" },
      { key: "shop", value: "convenience" },
    ],
  },
  { key: "pharmacy", labelKey: "icps.sectors.pharmacy", tags: [{ key: "amenity", value: "pharmacy" }] },
  { key: "hairdresser", labelKey: "icps.sectors.hairdresser", tags: [{ key: "shop", value: "hairdresser" }] },
  { key: "gym", labelKey: "icps.sectors.gym", tags: [{ key: "leisure", value: "fitness_centre" }] },
  { key: "car_repair", labelKey: "icps.sectors.carRepair", tags: [{ key: "shop", value: "car_repair" }] },
  {
    key: "medical",
    labelKey: "icps.sectors.medical",
    // some practices carry only the healthcare=* half of the pair
    tags: [
      { key: "amenity", value: "doctors" },
      { key: "healthcare", value: "doctor" },
      { key: "amenity", value: "dentist" },
      { key: "healthcare", value: "dentist" },
      { key: "amenity", value: "clinic" },
      { key: "healthcare", value: "clinic" },
    ],
  },
  // operator:type=private is rarely filled in Morocco, so requiring it would drop most schools; the site check sorts them
  { key: "school", labelKey: "icps.sectors.school", tags: [{ key: "amenity", value: "school" }] },
  {
    key: "estate_agent",
    labelKey: "icps.sectors.estateAgent",
    // older edits still use shop=estate_agent
    tags: [
      { key: "office", value: "estate_agent" },
      { key: "shop", value: "estate_agent" },
    ],
  },
  { key: "office", labelKey: "icps.sectors.office", tags: [{ key: "office", value: "company" }] },
] as const satisfies readonly { key: string; labelKey: string; tags: readonly OsmTag[] }[];

export type IcpSector = (typeof ICP_SECTORS)[number];
export type SectorKey = IcpSector["key"];
export const SECTOR_KEYS = ICP_SECTORS.map((sector) => sector.key) as [SectorKey, ...SectorKey[]];

// `tags` holds the alternatives: one is enough (website or contact:website)
export const ICP_SIGNALS = [
  {
    key: "takeaway",
    labelKey: "icps.signals.takeaway",
    tags: [
      { key: "takeaway", value: "yes" },
      { key: "takeaway", value: "only" },
    ],
  },
  {
    key: "has_website",
    labelKey: "icps.signals.hasWebsite",
    chipLabelKey: "icps.signals.hasWebsiteChip",
    tags: [
      { key: "website", value: null },
      { key: "contact:website", value: null },
    ],
  },
  { key: "opening_hours", labelKey: "icps.signals.openingHours", tags: [{ key: "opening_hours", value: null }] },
  { key: "outdoor_seating", labelKey: "icps.signals.outdoorSeating", tags: [{ key: "outdoor_seating", value: "yes" }] },
  {
    key: "stars_3_4",
    labelKey: "icps.signals.stars34",
    tags: [
      // S marks a «Superior» hotel of the same rank
      { key: "stars", value: "3" },
      { key: "stars", value: "3S" },
      { key: "stars", value: "4" },
      { key: "stars", value: "4S" },
    ],
    appliesTo: ["hotel", "guest_house"],
  },
  { key: "delivery", labelKey: "icps.signals.delivery", tags: [{ key: "delivery", value: "yes" }] },
] as const satisfies readonly {
  key: string;
  labelKey: string;
  // shorter text on the list's chips
  chipLabelKey?: string;
  tags: readonly OsmTag[];
  appliesTo?: readonly SectorKey[];
}[];

export type IcpSignal = (typeof ICP_SIGNALS)[number];
export type SignalKey = IcpSignal["key"];
export const SIGNAL_KEYS = ICP_SIGNALS.map((signal) => signal.key) as [SignalKey, ...SignalKey[]];

export const DEFAULT_SIGNALS: readonly SignalKey[] = ["has_website"];

export const RADIUS_STEPS = [5, 10, 15, 20, 30] as const;
export type RadiusKm = (typeof RADIUS_STEPS)[number];
export const DEFAULT_RADIUS_KM: RadiusKm = 15;

export const TARGET_SIZES = ["any", "independent", "small_chain", "large"] as const;
export type TargetSize = (typeof TARGET_SIZES)[number];
export const DEFAULT_TARGET_SIZE: TargetSize = "any";

export const TARGET_SIZE_LABEL_KEYS = {
  any: "icps.targetSizes.any",
  independent: "icps.targetSizes.independent",
  small_chain: "icps.targetSizes.smallChain",
  large: "icps.targetSizes.large",
} as const satisfies Record<TargetSize, string>;

export const ICP_STATUSES = ["suggested", "active"] as const;
export const ICP_ORIGINS = ["manual", "ai"] as const;
export const ICP_SUGGEST_STATUSES = ["idle", "running", "failed"] as const;
export type SuggestStatus = (typeof ICP_SUGGEST_STATUSES)[number];

export const ICP_LIMITS = {
  name: 80,
  sectorsMin: 1,
  sectorsMax: 5,
  citiesMin: 1,
  citiesMax: 3,
  excludes: 300,
  rationale: 200,
  suggestions: 3,
  perUser: 50,
} as const;

// each run spends model quota shared by the whole app; a failed run gives its attempt back
export const DAILY_ICP_SUGGEST_CAP_PER_USER = 3;

// a run lasts seconds; past this the server asks Trigger.dev instead of trusting the row
export const SUGGEST_STALE_MS = 5 * 60_000;
export const SUGGEST_RUN_TTL_S = 15 * 60;
export const SUGGEST_MAX_DURATION_S = 60;
// queued for the whole ttl, then executing for maxDuration: nothing can still be alive after that
export const SUGGEST_DEADLINE_MS = (SUGGEST_RUN_TTL_S + SUGGEST_MAX_DURATION_S) * 1000;
export const SUGGEST_POLL_MS = 2000;
export const SUGGEST_SLOW_POLL_MS = 10_000;

export const SUGGEST_ICPS_TASK_ID = "suggest-icps";

export const ICP_LIST_PATH: Route = "/icp";
export const NEW_ICP_PATH: Route = "/icp/nouveau";
export const icpPath = (id: string) => `/icp/${id}` as Route;
