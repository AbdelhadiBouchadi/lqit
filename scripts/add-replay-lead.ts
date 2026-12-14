// pnpm replay:lead --email <your account> --url https://<your-site>.vercel.app --name "<restaurant name>"
// puts your own fictitious restaurant site on your account as a lead, so one deep search can be recorded on it
import { eq } from "drizzle-orm";

import { db } from "@/database";
import { leads, leadSearches, user } from "@/database/schema";
import type { IcpSnapshot } from "@/modules/lead-searches/schemas";

const argValue = (name: string) => {
  const at = process.argv.indexOf(name);
  return at >= 0 ? process.argv[at + 1] : undefined;
};

const SNAPSHOT: IcpSnapshot = {
  name: "Rediffusion de la démo",
  sectors: ["restaurant"],
  cities: ["casablanca"],
  radiusKm: 10,
  targetSize: "independent",
  wantedSignals: ["website_missing", "website_broken", "website_slow", "website_no_https", "social_only"],
  excludes: null,
};

const main = async () => {
  const email = argValue("--email")?.toLowerCase();
  const url = argValue("--url");
  const name = argValue("--name");
  if (!email || !url || !name) throw new Error('usage: pnpm replay:lead --email <you> --url https://<site>.vercel.app --name "<name>"');
  const site = new URL(url);
  // the recording ends up public: a real business's site never goes in it
  if (site.protocol !== "https:" || !site.hostname.endsWith(".vercel.app")) throw new Error("refused: the site must be your own https://*.vercel.app address");

  const owner = await db.query.user.findFirst({ where: eq(user.email, email), columns: { id: true } });
  if (!owner) throw new Error(`no account for ${email}`);
  const now = new Date();
  const searchId = `replay-search-${owner.id}`;
  await db
    .insert(leadSearches)
    .values({
      id: searchId,
      userId: owner.id,
      icpSnapshot: SNAPSHOT,
      sources: [],
      targetCount: 20,
      status: "completed",
      // nothing was searched: it never counts toward a cap
      countsTowardCap: false,
      progress: { steps: [], events: [] },
      leadsFound: 1,
      leadsNew: 1,
      startedAt: now,
      endedAt: now,
    })
    .onConflictDoNothing();
  const [lead] = await db
    .insert(leads)
    .values({
      id: `replay-lead-${owner.id}`,
      userId: owner.id,
      searchId,
      source: "overture",
      companyName: name,
      category: "restaurant",
      cityKey: "casablanca",
      website: site.origin,
      domain: site.hostname,
      fitScore: 30,
      needScore: 0,
      score: 30,
    })
    .onConflictDoNothing()
    .returning({ id: leads.id });
  if (lead) {
    console.info(`Replay lead: /leads/${lead.id}. Open it, run «Analyse approfondie» and record the live view.`);
    return;
  }
  // a rerun with the same values is fine; different ones would leave the old site recorded under a success message
  const stored = await db.query.leads.findFirst({ where: eq(leads.id, `replay-lead-${owner.id}`), columns: { userId: true, website: true, companyName: true } });
  if (stored?.userId !== owner.id || stored.website !== site.origin || stored.companyName !== name) {
    throw new Error(`replay-lead-${owner.id} already holds ${stored?.companyName ?? "another lead"} (${stored?.website ?? "no site"}): delete it before adding a different site`);
  }
  console.info(`Replay lead: already there, /leads/replay-lead-${owner.id}.`);
};

main().catch((error: unknown) => {
  console.error("Replay lead failed:", error instanceof Error ? error.message : error);
  process.exitCode = 1;
});
