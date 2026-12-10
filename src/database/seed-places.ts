// fictitious places around Casablanca, so tests and the seeded account work without an Overture import;
// every url is on a reserved .test domain or a made-up social handle
export const SEED_RELEASE = "seed";

type Kind = "own" | "facebook" | "instagram" | "linktree" | "whatsapp" | "none" | "own_http";

interface SeedPlaceSpec {
  name: string;
  category: string;
  // offset from the Casablanca centre, in km
  north: number;
  east: number;
  kind: Kind;
  confidence: number;
  status?: "open" | "permanently_closed" | "temporarily_closed";
  locality?: string;
}

const CENTER = { lat: 33.5731, lon: -7.5898 };
const KM_LAT = 1 / 111.32;
const KM_LON = 1 / (111.32 * Math.cos((CENTER.lat * Math.PI) / 180));

const SPECS: SeedPlaceSpec[] = [
  { name: "Café Bab Marrakech", category: "cafe", north: 0.4, east: 0.2, kind: "none", confidence: 0.92, locality: "Médina" },
  { name: "Café des Arènes", category: "cafe", north: -1.1, east: 0.8, kind: "facebook", confidence: 0.88, locality: "Maârif" },
  { name: "Le Petit Atlas Coffee", category: "coffee_shop", north: 2.0, east: -1.4, kind: "instagram", confidence: 0.81, locality: "Anfa" },
  { name: "Torréfaction Zerktouni", category: "coffee_shop", north: -0.6, east: -2.2, kind: "own", confidence: 0.95, locality: "Racine" },
  { name: "Café Oasis Bourgogne", category: "cafe", north: 1.3, east: -2.8, kind: "linktree", confidence: 0.74, locality: "Bourgogne" },
  { name: "Salon de thé Dar Lmima", category: "tea_room", north: 0.2, east: 1.9, kind: "whatsapp", confidence: 0.67, locality: "Habous" },
  { name: "Café Gauthier", category: "cafe", north: -0.3, east: -0.9, kind: "own_http", confidence: 0.79, locality: "Gauthier" },
  { name: "Café Belvédère", category: "cafe", north: 3.1, east: 2.4, kind: "none", confidence: 0.58, locality: "Belvédère" },
  { name: "Café du Parc Murdoch", category: "cafe", north: 0.9, east: -0.5, kind: "facebook", confidence: 0.83, locality: "Centre-ville" },
  { name: "Café Hay Mohammadi", category: "cafe", north: 2.4, east: 5.1, kind: "none", confidence: 0.61, locality: "Hay Mohammadi" },
  { name: "Café Ancien Tramway", category: "cafe", north: -2.7, east: 1.6, kind: "own", confidence: 0.86, status: "permanently_closed", locality: "Derb Ghallef" },
  { name: "Restaurant Dar Zitoun", category: "restaurant", north: -1.8, east: -1.2, kind: "own", confidence: 0.94, locality: "Maârif" },
  { name: "Restaurant Al Bahia", category: "restaurant", north: 0.7, east: 0.6, kind: "none", confidence: 0.9, locality: "Médina" },
  { name: "Le Comptoir de Racine", category: "restaurant", north: -0.8, east: -2.6, kind: "instagram", confidence: 0.87, locality: "Racine" },
  { name: "Restaurant La Sqala du Port", category: "restaurant", north: 1.6, east: 0.9, kind: "own", confidence: 0.96, locality: "Port" },
  { name: "Chez Hajja Fatima", category: "restaurant", north: -3.4, east: 2.2, kind: "none", confidence: 0.71, locality: "Derb Sultan" },
  { name: "Restaurant Riad Anfa", category: "restaurant", north: 2.8, east: -3.9, kind: "facebook", confidence: 0.82, locality: "Anfa" },
  { name: "Brasserie du Boulevard d'Anfa", category: "restaurant", north: 0.1, east: -1.7, kind: "own_http", confidence: 0.77, locality: "Gauthier" },
  { name: "Restaurant Tajine et Grillades Oulfa", category: "restaurant", north: -5.9, east: -4.3, kind: "none", confidence: 0.64, locality: "Oulfa" },
  { name: "La Table de Bourgogne", category: "restaurant", north: 1.0, east: -3.2, kind: "own", confidence: 0.91, locality: "Bourgogne" },
  { name: "Restaurant Poissons de Aïn Diab", category: "restaurant", north: 2.2, east: -6.8, kind: "instagram", confidence: 0.85, locality: "Aïn Diab" },
  { name: "Restaurant Le Cèdre du Maârif", category: "restaurant", north: -1.4, east: -1.9, kind: "linktree", confidence: 0.73, locality: "Maârif" },
  { name: "Restaurant Familial Sidi Belyout", category: "restaurant", north: 1.2, east: 0.3, kind: "whatsapp", confidence: 0.69, locality: "Sidi Belyout" },
  { name: "Restaurant Panorama Corniche", category: "restaurant", north: 2.9, east: -5.2, kind: "own", confidence: 0.93, status: "temporarily_closed", locality: "Corniche" },
  { name: "Restaurant Les Saveurs de Californie", category: "restaurant", north: -7.6, east: -1.1, kind: "facebook", confidence: 0.76, locality: "Californie" },
  { name: "Bistrot Mers Sultan", category: "casual_eatery", north: -1.0, east: 1.1, kind: "none", confidence: 0.8, locality: "Mers Sultan" },
  { name: "Resto Rapide Hay Hassani", category: "casual_eatery", north: -3.8, east: -6.0, kind: "facebook", confidence: 0.62, locality: "Hay Hassani" },
  { name: "Restaurant Lointain Mohammedia", category: "restaurant", north: 14.0, east: 18.0, kind: "own", confidence: 0.95, locality: "Mohammedia" },
  { name: "Snack Al Waha", category: "fast_food_restaurant", north: -0.2, east: 0.4, kind: "none", confidence: 0.84, locality: "Centre-ville" },
  { name: "Snack Chez Hamid", category: "fast_food_restaurant", north: -2.1, east: 0.2, kind: "whatsapp", confidence: 0.7, locality: "Derb Omar" },
  { name: "Tacos du Maârif", category: "fast_food_restaurant", north: -1.6, east: -1.5, kind: "instagram", confidence: 0.89, locality: "Maârif" },
  { name: "Burger Factory Casa", category: "fast_food_restaurant", north: 0.5, east: -2.0, kind: "own", confidence: 0.9, locality: "Racine" },
  { name: "Sandwicherie Bd Zerktouni", category: "sandwich_shop", north: -0.9, east: -1.0, kind: "own_http", confidence: 0.72, locality: "Gauthier" },
  { name: "Pizza Nostra Bourgogne", category: "fast_food_restaurant", north: 1.4, east: -2.9, kind: "linktree", confidence: 0.78, locality: "Bourgogne" },
  { name: "Snack Sbata", category: "fast_food_restaurant", north: -6.2, east: 4.8, kind: "none", confidence: 0.6, locality: "Sbata" },
  { name: "Shawarma Lahbib", category: "fast_food_restaurant", north: 0.3, east: 1.2, kind: "facebook", confidence: 0.75, locality: "Médina" },
  { name: "Panini Express Derb Ghallef", category: "sandwich_shop", north: -2.5, east: -0.7, kind: "none", confidence: 0.66, locality: "Derb Ghallef" },
  { name: "Snack Express Ain Sebaa", category: "fast_food_restaurant", north: 4.2, east: 7.9, kind: "instagram", confidence: 0.79, locality: "Aïn Sebaâ" },
  { name: "Boulangerie Amal", category: "bakery", north: -0.5, east: 0.9, kind: "none", confidence: 0.86, locality: "Mers Sultan" },
  { name: "Pâtisserie Les Délices de Gauthier", category: "dessert_shop", north: -0.1, east: -1.1, kind: "instagram", confidence: 0.91, locality: "Gauthier" },
  { name: "Boulangerie Paul Racine", category: "bakery", north: -0.7, east: -2.4, kind: "own", confidence: 0.97, locality: "Racine" },
  { name: "Glacier Venezia Corniche", category: "ice_cream_shop", north: 2.6, east: -5.6, kind: "facebook", confidence: 0.8, locality: "Corniche" },
  { name: "Hôtel Les Saisons", category: "hotel", north: 0.6, east: -0.2, kind: "own", confidence: 0.93, locality: "Centre-ville" },
  { name: "Hôtel Bon Repos", category: "hotel", north: 0.9, east: 0.8, kind: "none", confidence: 0.68, locality: "Médina" },
  { name: "Riad Casa Habous", category: "guest_house", north: -1.9, east: 2.0, kind: "own_http", confidence: 0.74, locality: "Habous" },
  { name: "Salon Lalla Coiffure", category: "hair_salon", north: -1.2, east: -0.4, kind: "instagram", confidence: 0.77, locality: "Maârif" },
  { name: "Barbier Le Gentleman", category: "barber", north: 0.0, east: -1.4, kind: "linktree", confidence: 0.82, locality: "Gauthier" },
  { name: "Institut Beauté Anfa", category: "beauty_salon", north: 2.3, east: -3.3, kind: "own", confidence: 0.88, locality: "Anfa" },
  { name: "Pharmacie du Boulevard", category: "pharmacy", north: 0.2, east: -0.6, kind: "none", confidence: 0.95, locality: "Centre-ville" },
  { name: "Pharmacie Oulfa", category: "pharmacy", north: -5.4, east: -4.0, kind: "facebook", confidence: 0.81, locality: "Oulfa" },
  { name: "Fitness Club Maârif", category: "gym", north: -1.5, east: -2.1, kind: "own", confidence: 0.9, locality: "Maârif" },
  { name: "Gym Power Hay Hassani", category: "gym", north: -4.0, east: -5.5, kind: "instagram", confidence: 0.73, locality: "Hay Hassani" },
  { name: "Garage Atlas Auto", category: "automotive_repair", north: -3.0, east: 3.6, kind: "none", confidence: 0.7, locality: "Hay Mohammadi" },
  { name: "Cabinet Dentaire Dr. Anfa", category: "dental_clinic", north: 1.8, east: -2.6, kind: "own", confidence: 0.92, locality: "Anfa" },
  { name: "École Privée Les Lauriers", category: "private_school", north: -2.9, east: -3.1, kind: "own_http", confidence: 0.85, locality: "Oasis" },
  { name: "Agence Immobilière Ghandi", category: "real_estate_agent", north: -1.0, east: -3.5, kind: "facebook", confidence: 0.79, locality: "Ghandi" },
  { name: "Café Low Confidence", category: "cafe", north: 0.3, east: 0.1, kind: "facebook", confidence: 0.32, locality: "Centre-ville" },
  { name: "Restaurant Fiche Ancienne", category: "restaurant", north: -0.4, east: 0.7, kind: "none", confidence: 0.41, locality: "Mers Sultan" },
  {
    name: "Restaurant Le Grand Nom Très Long de la Corniche et des Plages d'Aïn Diab, Cuisine Marocaine et Méditerranéenne",
    category: "restaurant",
    north: 2.5,
    east: -6.1,
    kind: "own",
    confidence: 0.84,
    locality: "Aïn Diab",
  },
  { name: "Snack Le Rapide Bis", category: "fast_food_restaurant", north: -0.25, east: 0.45, kind: "none", confidence: 0.63, locality: "Centre-ville" },
];

const slug = (name: string) =>
  name
    .normalize("NFKD")
    .replace(/\p{Diacritic}/gu, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 40);

const urlsFor = (kind: Kind, name: string) => {
  const handle = slug(name);
  switch (kind) {
    case "own":
      return { websites: [`https://${handle}.test/`], socials: [`https://www.facebook.com/${handle}`] };
    case "own_http":
      return { websites: [`http://${handle}.test/`], socials: [] };
    case "facebook":
      return { websites: [`https://www.facebook.com/${handle}`], socials: [`https://www.facebook.com/${handle}`] };
    case "instagram":
      return { websites: [`https://www.instagram.com/${handle}/`], socials: [] };
    case "linktree":
      return { websites: [`https://linktr.ee/${handle}`], socials: [`https://www.instagram.com/${handle}/`] };
    case "whatsapp":
      return { websites: ["https://wa.me/212600000000"], socials: [] };
    case "none":
      return { websites: [], socials: [] };
  }
};

export const SEED_PLACES = SPECS.map((spec, index) => ({
  id: `seed_${String(index + 1).padStart(3, "0")}`,
  name: spec.name,
  basicCategory: spec.category,
  taxonomyPrimary: spec.category,
  taxonomyAlternates: [] as string[],
  confidence: spec.confidence,
  operatingStatus: spec.status ?? "open",
  ...urlsFor(spec.kind, spec.name),
  emails: [] as string[],
  phones: index % 3 === 0 ? [] : [`+2125220${String(10000 + index * 37).slice(-5)}`],
  address: null,
  locality: spec.locality ?? "Casablanca",
  postcode: null,
  region: "Casablanca-Settat",
  lat: CENTER.lat + spec.north * KM_LAT,
  lon: CENTER.lon + spec.east * KM_LON,
  sourceDatasets: ["meta"],
  sourceUpdatedAt: new Date(index % 5 === 0 ? "2022-03-01T00:00:00Z" : "2026-09-15T00:00:00Z"),
  release: SEED_RELEASE,
}));
