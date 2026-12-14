// idempotent: fixed ids and onConflictDoNothing, so a second run changes nothing; runs with the react-server
// condition so `@/database`, guarded by server-only, loads outside Next.js
import { hashPassword } from "better-auth/crypto";

import { db } from "@/database";

import { seedDeepSearch } from "./seed-deep";
import { seedDemo } from "./seed-demo";
import { seedStudioNakhla } from "./seed-searches";
import { account, businessProfiles, icps, user } from "./schema";

// local demo accounts only: the dev branch never holds real users' data
const SEED_PASSWORD = "atlas-emballage-2026";

const SEED_USERS = [
  { id: "seed-user-atlas", name: "Salma Bennani", email: "salma@atlas-emballage.ma" },
  { id: "seed-user-manual", name: "Youssef Alaoui", email: "youssef@menuiserie-alaoui.ma" },
  { id: "seed-user-nakhla", name: "Salma Bennani", email: "salma@studionakhla.ma" },
] as const;

const DRAFTED_AT = new Date("2026-12-03T09:14:00Z");

const seed = async () => {
  const password = await hashPassword(SEED_PASSWORD);

  await db
    .insert(user)
    .values(SEED_USERS.map((seedUser) => ({ ...seedUser, emailVerified: true })))
    .onConflictDoNothing();
  await db
    .insert(account)
    .values(
      SEED_USERS.map((seedUser) => ({
        id: `${seedUser.id}-credential`,
        accountId: seedUser.id,
        providerId: "credential",
        userId: seedUser.id,
        password,
      })),
    )
    .onConflictDoNothing();

  await db
    .insert(businessProfiles)
    .values([
      {
        id: "seed-profile-atlas",
        userId: "seed-user-atlas",
        websiteUrl: "https://atlas-emballage.ma",
        companyName: "Atlas Emballage",
        offer:
          "Gobelets en carton imprimés, boîtes pâtissières, sacs kraft et couverts en bois pour la vente à emporter. Impression du logo du client dès 1 000 pièces.",
        currentCustomers: "Cafés, boulangeries-pâtisseries et snacks indépendants, surtout à Casablanca et Rabat.",
        strengths: [
          "Logo imprimé dès 1 000 pièces",
          "Livraison en 48 h Casablanca-Rabat",
          "Papier certifié FSC",
          "Fabriqué à Aïn Sebaâ",
        ],
        serviceArea: ["casablanca", "rabat", "sale", "mohammedia"],
        aiFields: ["companyName", "offer", "currentCustomers", "strengths"],
        sourcePages: [
          { url: "https://atlas-emballage.ma/", excerpt: "Votre logo sur nos gobelets, dès 1 000 pièces.", fetchedAt: DRAFTED_AT.toISOString() },
          { url: "https://atlas-emballage.ma/produits", excerpt: "Gobelets 8, 12 et 16 oz, boîtes pâtissières, sacs kraft…", fetchedAt: DRAFTED_AT.toISOString() },
          { url: "https://atlas-emballage.ma/a-propos", excerpt: "Depuis 2014, notre atelier d’Aïn Sebaâ…", fetchedAt: DRAFTED_AT.toISOString() },
          { url: "https://atlas-emballage.ma/livraison", excerpt: "Livraison en 48 h à Casablanca, Rabat et Mohammedia.", fetchedAt: DRAFTED_AT.toISOString() },
        ],
        draftStatus: "ready",
        draftDay: "2026-12-03",
        draftCount: 1,
        draftedAt: DRAFTED_AT,
        confirmedAt: DRAFTED_AT,
      },
      {
        id: "seed-profile-manual",
        userId: "seed-user-manual",
        companyName: "Menuiserie Alaoui",
        offer: "Comptoirs, étagères et mobilier sur mesure en bois massif pour cafés, restaurants et boutiques.",
        currentCustomers: "Cafés et restaurants qui ouvrent ou se rénovent, à Fès et Meknès.",
        strengths: ["Pose comprise", "Devis sous 48 h", "Bois de cèdre de l’Atlas"],
        serviceArea: ["fes", "meknes"],
        draftStatus: "idle",
        confirmedAt: new Date("2026-12-04T15:30:00Z"),
      },
    ])
    .onConflictDoNothing();

  await db
    .insert(icps)
    .values([
      {
        id: "seed-icp-cafes-casa",
        userId: "seed-user-atlas",
        name: "Cafés à emporter, Casablanca",
        sectors: ["cafe", "fast_food"],
        cities: ["casablanca"],
        radiusKm: 15,
        targetSize: "independent",
        wantedSignals: ["website_missing", "social_only"],
        excludes: "Grandes chaînes nationales et internationales, cafés d’hôtels.",
        status: "active",
        origin: "manual",
        createdAt: new Date("2026-12-03T10:00:00Z"),
        updatedAt: new Date("2026-12-05T10:00:00Z"),
      },
      {
        id: "seed-icp-boulangeries-rabat",
        userId: "seed-user-atlas",
        name: "Boulangeries-pâtisseries, Rabat-Salé",
        sectors: ["bakery", "pastry"],
        cities: ["rabat", "sale"],
        radiusKm: 10,
        targetSize: "independent",
        wantedSignals: ["website_missing"],
        status: "active",
        origin: "manual",
        createdAt: new Date("2026-12-03T10:05:00Z"),
        updatedAt: new Date("2026-12-04T10:00:00Z"),
      },
      {
        id: "seed-icp-hotels-marrakech",
        userId: "seed-user-atlas",
        name: "Hôtels 3-4 étoiles, Marrakech",
        sectors: ["hotel"],
        cities: ["marrakech"],
        radiusKm: 20,
        targetSize: "small_chain",
        wantedSignals: ["website_broken", "website_slow"],
        excludes: "Hôtels de luxe et grands groupes internationaux.",
        status: "active",
        origin: "ai",
        rationale: "Les petits-déjeuners et les room services consomment des gobelets et des sacs à emporter.",
        createdAt: new Date("2026-12-03T10:10:00Z"),
        updatedAt: new Date("2026-12-03T10:10:00Z"),
      },
      {
        id: "seed-icp-snacks-mohammedia",
        userId: "seed-user-atlas",
        name: "Snacks et sandwicheries, Mohammedia",
        sectors: ["fast_food"],
        cities: ["mohammedia"],
        // the design shows 8 km; the closest step the form offers is 10
        radiusKm: 10,
        targetSize: "independent",
        wantedSignals: ["website_missing", "social_only"],
        status: "suggested",
        origin: "ai",
        rationale: "Beaucoup de vente à emporter, et peu servis par les grossistes de Casablanca.",
      },
      {
        id: "seed-icp-glaciers-casa",
        userId: "seed-user-atlas",
        name: "Glaciers, Casablanca",
        sectors: ["ice_cream"],
        cities: ["casablanca"],
        radiusKm: 15,
        targetSize: "independent",
        wantedSignals: ["website_missing"],
        status: "suggested",
        origin: "ai",
        rationale: "Gobelets et pots imprimés, avec un pic de commandes d’avril à septembre.",
      },
    ])
    .onConflictDoNothing();

  await seedStudioNakhla("seed-user-nakhla");
  await seedDeepSearch("seed-user-nakhla");
};

// `--demo` seeds the public demo account only: what production gets, with no local test account
const demoOnly = process.argv.includes("--demo");

const report = (demo: Awaited<ReturnType<typeof seedDemo>>) => {
  if (!demo.seeded) console.info("Demo: skipped, DEMO_ACCOUNT_EMAIL is not set.");
  else console.info(`Demo: ${demo.email}, rows ${JSON.stringify(demo.counts)}.`);
};

(demoOnly
  ? seedDemo().then(report)
  : seed()
      .then(() => seedDemo())
      .then((demo) => {
        report(demo);
        console.info(`Seed: done. Sign in as ${SEED_USERS.map((seedUser) => seedUser.email).join(", ")} with "${SEED_PASSWORD}".`);
      })
)
  .catch((error: unknown) => {
    console.error("Seed failed:", error);
    process.exitCode = 1;
  });
