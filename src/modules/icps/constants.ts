import type { Route } from "next";

export interface OsmTag {
  key: string;
  // null means «the key is present, any value» (opening_hours, website)
  value: string | null;
}

// the only sectors a profile or the AI may use. `overtureCategories` are taxonomy keys matched against a place's
// basic_category, taxonomy primary or alternates (release 2026-11-18); `tags` select places on OpenStreetMap
export const ICP_SECTORS = [
  {
    key: "cafe",
    labelKey: "icps.sectors.cafe",
    overtureCategories: ["cafe", "coffee_shop", "tea_room"],
    tags: [{ key: "amenity", value: "cafe" }],
  },
  {
    key: "fast_food",
    labelKey: "icps.sectors.fastFood",
    overtureCategories: ["fast_food_restaurant", "sandwich_shop"],
    tags: [{ key: "amenity", value: "fast_food" }],
  },
  {
    key: "restaurant",
    labelKey: "icps.sectors.restaurant",
    overtureCategories: ["restaurant", "casual_eatery"],
    tags: [{ key: "amenity", value: "restaurant" }],
  },
  { key: "bakery", labelKey: "icps.sectors.bakery", overtureCategories: ["bakery"], tags: [{ key: "shop", value: "bakery" }] },
  {
    key: "pastry",
    labelKey: "icps.sectors.pastry",
    overtureCategories: ["patisserie_cake_shop", "dessert_shop"],
    tags: [{ key: "shop", value: "pastry" }],
  },
  {
    key: "ice_cream",
    labelKey: "icps.sectors.iceCream",
    overtureCategories: ["ice_cream_shop", "gelato_shop", "frozen_yogurt_shop"],
    // shop=ice_cream is a rarer duplicate the wiki doesn't deprecate, so both are searched
    tags: [
      { key: "amenity", value: "ice_cream" },
      { key: "shop", value: "ice_cream" },
    ],
  },
  { key: "hotel", labelKey: "icps.sectors.hotel", overtureCategories: ["hotel", "resort"], tags: [{ key: "tourism", value: "hotel" }] },
  {
    key: "guest_house",
    labelKey: "icps.sectors.guestHouse",
    overtureCategories: ["guest_house", "bed_and_breakfast", "inn", "hostel"],
    tags: [{ key: "tourism", value: "guest_house" }],
  },
  {
    key: "grocery",
    labelKey: "icps.sectors.grocery",
    overtureCategories: ["grocery_store", "convenience_store"],
    tags: [
      { key: "shop", value: "supermarket" },
      { key: "shop", value: "convenience" },
    ],
  },
  {
    key: "pharmacy",
    labelKey: "icps.sectors.pharmacy",
    overtureCategories: ["pharmacy", "pharmacy_and_drug_store"],
    tags: [{ key: "amenity", value: "pharmacy" }],
  },
  {
    key: "hairdresser",
    labelKey: "icps.sectors.hairdresser",
    overtureCategories: ["hair_salon", "barber", "beauty_salon", "hair_stylist"],
    tags: [{ key: "shop", value: "hairdresser" }],
  },
  {
    key: "gym",
    labelKey: "icps.sectors.gym",
    overtureCategories: ["gym", "fitness_studio"],
    tags: [{ key: "leisure", value: "fitness_centre" }],
  },
  {
    key: "car_repair",
    labelKey: "icps.sectors.carRepair",
    overtureCategories: ["automotive_repair", "auto_body_shop", "tire_dealer_and_repair", "automotive_service"],
    tags: [{ key: "shop", value: "car_repair" }],
  },
  {
    key: "medical",
    labelKey: "icps.sectors.medical",
    overtureCategories: [
      "dental_clinic",
      "general_dentistry",
      "doctors_office",
      "primary_care_or_general_clinic",
      "family_practice",
    ],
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
  {
    key: "school",
    labelKey: "icps.sectors.school",
    overtureCategories: ["private_school", "school", "preschool", "specialty_school"],
    tags: [{ key: "amenity", value: "school" }],
  },
  {
    key: "estate_agent",
    labelKey: "icps.sectors.estateAgent",
    overtureCategories: ["real_estate_agent", "real_estate_service"],
    // older edits still use shop=estate_agent
    tags: [
      { key: "office", value: "estate_agent" },
      { key: "shop", value: "estate_agent" },
    ],
  },
  {
    key: "office",
    labelKey: "icps.sectors.office",
    overtureCategories: ["corporate_or_business_office", "b2b_office_and_professional_service", "coworking_space"],
    tags: [{ key: "office", value: "company" }],
  },
] as const satisfies readonly {
  key: string;
  labelKey: string;
  overtureCategories: readonly string[];
  tags: readonly OsmTag[];
}[];

export type IcpSector = (typeof ICP_SECTORS)[number];
export type SectorKey = IcpSector["key"];
export const SECTOR_KEYS = ICP_SECTORS.map((sector) => sector.key) as [SectorKey, ...SectorKey[]];

// what shows a business needs a web agency; detected on every lead, scored only when the profile wants it
export const NEED_SIGNALS = [
  {
    key: "website_missing",
    labelKey: "icps.needSignals.websiteMissing.label",
    chipKey: "icps.needSignals.websiteMissing.chip",
    descriptionKey: "icps.needSignals.websiteMissing.description",
    points: 40,
    graded: false,
    icon: "globeX",
  },
  {
    key: "website_broken",
    labelKey: "icps.needSignals.websiteBroken.label",
    chipKey: "icps.needSignals.websiteBroken.chip",
    descriptionKey: "icps.needSignals.websiteBroken.description",
    points: 35,
    graded: false,
    icon: "circleAlert",
  },
  {
    key: "website_slow",
    labelKey: "icps.needSignals.websiteSlow.label",
    chipKey: "icps.needSignals.websiteSlow.chip",
    descriptionKey: "icps.needSignals.websiteSlow.description",
    points: 20,
    graded: true,
    icon: "gauge",
  },
  {
    key: "website_no_https",
    labelKey: "icps.needSignals.websiteNoHttps.label",
    chipKey: "icps.needSignals.websiteNoHttps.chip",
    descriptionKey: "icps.needSignals.websiteNoHttps.description",
    points: 15,
    graded: false,
    icon: "lockOpen",
  },
  {
    key: "social_only",
    labelKey: "icps.needSignals.socialOnly.label",
    chipKey: "icps.needSignals.socialOnly.chip",
    descriptionKey: "icps.needSignals.socialOnly.description",
    points: 20,
    graded: true,
    icon: "share",
  },
] as const satisfies readonly {
  key: string;
  labelKey: string;
  chipKey: string;
  descriptionKey: string;
  // the most the signal gives; a graded signal can reach less
  points: number;
  graded: boolean;
  icon: string;
}[];

export type NeedSignal = (typeof NEED_SIGNALS)[number];
export type NeedSignalKey = NeedSignal["key"];
export type NeedSignalIcon = NeedSignal["icon"];
export const NEED_SIGNAL_KEYS = NEED_SIGNALS.map((signal) => signal.key) as [NeedSignalKey, ...NeedSignalKey[]];
export const DEFAULT_WANTED_SIGNALS: readonly NeedSignalKey[] = NEED_SIGNAL_KEYS;

// a missing site and a broken one describe the same gap, so only the larger counts
export const EXCLUSIVE_SIGNALS: readonly NeedSignalKey[] = ["website_missing", "website_broken"];
export const FIT_SCORE_MAX = 40;
export const NEED_SCORE_MAX = 60;

// Google's mobile LCP bands: over 2.5 s needs improvement, over 4 s is poor
export const SLOW_LCP_MS = 4000;
export const SLOW_LCP_FAIR_MS = 2500;
// our single GET is lighter than a browser render, so its lines sit lower
export const SLOW_FETCH_MS = 3000;
export const SLOW_FETCH_FAIR_MS = 2000;
export const SLOW_GRADES = { poor: 20, fair: 10 } as const;

// a link-in-bio page or a site that only points to a social page is a site-shaped gap, so it weighs most
export const SOCIAL_NETWORKS = ["facebook", "instagram", "tiktok", "whatsapp"] as const;
export const SOCIAL_GRADES = { linkInBio: 20, several: 15, one: 10 } as const;

// fit is computed, not given by the model: the model only says match, partial, no_match or unknown
export const FIT_POINTS = { sector: 12, zone: 10, listing: 8, size: 5, notes: 5 } as const;
export const FIT_ALTERNATE_SECTOR_POINTS = 6;
export const FIT_ZONE_MIN_INSIDE = 2;
export const FIT_LISTING_POINTS = { phone: 3, email: 2, address: 1, confidenceHigh: 2, confidenceMid: 1, osm: 1 } as const;
export const FIT_CONFIDENCE_HIGH = 0.77;
export const FIT_CONFIDENCE_MID = 0.5;
export const FIT_VERDICT_POINTS = {
  size: { match: 5, partial: 3, unknown: 2, no_match: 0 },
  notes: { match: 5, partial: 3, unknown: 3, no_match: 0 },
} as const;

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
  wantedSignalsMin: 1,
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
