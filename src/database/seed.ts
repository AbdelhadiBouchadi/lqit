// idempotent: fixed ids and onConflictDoNothing, so a second run changes nothing; runs with the react-server
// condition so `@/database`, guarded by server-only, loads outside Next.js
import { hashPassword } from "better-auth/crypto";

import { db } from "@/database";

import { account, businessProfiles, user } from "./schema";

// local demo accounts only: the dev branch never holds real users' data
const SEED_PASSWORD = "atlas-emballage-2026";

const SEED_USERS = [
  { id: "seed-user-atlas", name: "Salma Bennani", email: "salma@atlas-emballage.ma" },
  { id: "seed-user-manual", name: "Youssef Alaoui", email: "youssef@menuiserie-alaoui.ma" },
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
};

seed()
  .then(() => {
    console.info(`Seed: done. Sign in as ${SEED_USERS[0].email} or ${SEED_USERS[1].email} with "${SEED_PASSWORD}".`);
  })
  .catch((error: unknown) => {
    console.error("Seed failed:", error);
    process.exitCode = 1;
  });
