/**
 * Sample data for /systeme, from the approved screens (design/lqit-screens-v1.html). Fictitious companies.
 * This is data, the kind a procedure returns, not UI copy: labels and statuses still come from fr.json.
 */

export const SAMPLE_LEAD_STATUSES = ["new", "qualified", "contacted", "won", "lost", "discarded"] as const;
export type SampleLeadStatus = (typeof SAMPLE_LEAD_STATUSES)[number];

export const SAMPLE_RUN_STATUSES = ["queued", "running", "completed", "failed", "canceled"] as const;
export type SampleRunStatus = (typeof SAMPLE_RUN_STATUSES)[number];

export interface SampleLead {
  id: string;
  name: string;
  domain: string;
  district: string;
  score: number;
  status: SampleLeadStatus;
}

export const SAMPLE_LEADS: readonly SampleLead[] = [
  { id: "l1", name: "Café Bloom", domain: "bloomcafe.ma", district: "Maârif", score: 91, status: "new" },
  { id: "l2", name: "Torréfaction Amal", domain: "torrefaction-amal.ma", district: "Derb Sultan", score: 87, status: "qualified" },
  { id: "l3", name: "Moka Station", domain: "mokastation.ma", district: "Anfa", score: 82, status: "contacted" },
  { id: "l4", name: "Pâtisserie Les Orangers", domain: "lesorangers.ma", district: "Agdal, Rabat", score: 77, status: "won" },
  { id: "l5", name: "Dar Atay", domain: "daratay.com", district: "Habous", score: 74, status: "new" },
  { id: "l6", name: "Le Petit Fournil", domain: "lepetitfournil.ma", district: "Hassan, Rabat", score: 71, status: "qualified" },
  { id: "l7", name: "Brunch & Co", domain: "brunchco.ma", district: "Racine", score: 68, status: "new" },
  { id: "l8", name: "Café Zellige", domain: "cafezellige.ma", district: "Aïn Diab", score: 61, status: "new" },
  { id: "l9", name: "Snack Al Bahja", domain: "albahja-snack.ma", district: "Hay Hassani", score: 54, status: "discarded" },
  { id: "l10", name: "Kahwa Lab", domain: "kahwalab.ma", district: "Bourgogne", score: 46, status: "lost" },
];

export const SAMPLE_PAGE_SIZE = 4;

/** Sectors as 04-icps will offer them: a label and the OpenStreetMap tag behind it. */
export const SAMPLE_SECTORS = [
  { value: "cafe", label: "Café", hint: "amenity=cafe" },
  { value: "fast_food", label: "Restauration rapide", hint: "amenity=fast_food" },
  { value: "restaurant", label: "Restaurant", hint: "amenity=restaurant" },
  { value: "bakery", label: "Boulangerie", hint: "shop=bakery" },
  { value: "pastry", label: "Pâtisserie", hint: "shop=pastry" },
  { value: "hotel", label: "Hôtel", hint: "tourism=hotel" },
] as const;

export const SAMPLE_CITIES = [
  { value: "casablanca", label: "Casablanca" },
  { value: "rabat", label: "Rabat" },
  { value: "marrakech", label: "Marrakech" },
  { value: "tanger", label: "Tanger" },
  { value: "fes", label: "Fès" },
  { value: "agadir", label: "Agadir" },
] as const;

export const SAMPLE_GOALS = ["10", "20", "30"] as const;

export const SAMPLE_SEARCH = "Cafés à emporter, Casablanca";
export const SAMPLE_COMPANY = "Torréfaction Amal";
export const SAMPLE_USER = { name: "Salma Bennani", email: "salma@atlas-emballage.ma" };
export const SAMPLE_QUOTA = { used: 1, limit: 3 };
