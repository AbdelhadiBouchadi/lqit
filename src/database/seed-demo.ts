import { hashPassword } from "better-auth/crypto";
import { and, count, eq, lt, type SQL } from "drizzle-orm";
import type { PgTable } from "drizzle-orm/pg-core";

import { db } from "@/database";
import { env } from "@/env";
import { demoReplay } from "@/modules/deep-search/server/replay";

import { buildDemoData, DEMO_USER_ID, DEMO_USER_NAME } from "./demo-data";
import {
  account,
  businessProfiles,
  deepAnalyses,
  icps,
  leadEvents,
  leadEvidence,
  leads,
  leadSearches,
  leadSignals,
  outreachDrafts,
  session,
  user,
} from "./schema";

export const demoEmail = () => (env.DEMO_ACCOUNT_EMAIL ?? env.NEXT_PUBLIC_DEMO_ACCOUNT_EMAIL)?.trim().toLowerCase() ?? null;

// the demo's own rows, table by table: what a reset deletes and what the dry run reports
const OWNED: [string, PgTable, SQL][] = [
  ["business_profiles", businessProfiles, eq(businessProfiles.userId, DEMO_USER_ID)],
  ["icps", icps, eq(icps.userId, DEMO_USER_ID)],
  ["lead_searches", leadSearches, eq(leadSearches.userId, DEMO_USER_ID)],
  ["leads", leads, eq(leads.userId, DEMO_USER_ID)],
  ["lead_signals", leadSignals, eq(leadSignals.userId, DEMO_USER_ID)],
  ["lead_evidence", leadEvidence, eq(leadEvidence.userId, DEMO_USER_ID)],
  ["lead_events", leadEvents, eq(leadEvents.userId, DEMO_USER_ID)],
  ["outreach_drafts", outreachDrafts, eq(outreachDrafts.userId, DEMO_USER_ID)],
  ["deep_analyses", deepAnalyses, eq(deepAnalyses.userId, DEMO_USER_ID)],
];

export const countDemoRows = async () => {
  const totals = await Promise.all(
    OWNED.map(async ([name, table, where]) => {
      const [row] = await db.select({ total: count() }).from(table).where(where);
      return [name, row?.total ?? 0] as const;
    }),
  );
  return Object.fromEntries(totals) as Record<string, number>;
};

const assertDemoOwnsEmail = async (email: string) => {
  const existing = await db.query.user.findFirst({ where: eq(user.email, email), columns: { id: true } });
  if (existing && existing.id !== DEMO_USER_ID) {
    throw new Error(`${email} already belongs to another account (${existing.id}): delete it before seeding the demo`);
  }
};

// the account itself; the e-mail and password follow the env on every run, so the public pair always signs in
const ensureDemoUser = async (email: string) => {
  await assertDemoOwnsEmail(email);
  await db
    .insert(user)
    .values({ id: DEMO_USER_ID, name: DEMO_USER_NAME, email, emailVerified: true })
    .onConflictDoUpdate({ target: user.id, set: { email } });
  const password = env.NEXT_PUBLIC_DEMO_ACCOUNT_PASSWORD;
  if (!password) return;
  const hash = await hashPassword(password);
  await db
    .insert(account)
    .values({ id: `${DEMO_USER_ID}-credential`, accountId: DEMO_USER_ID, providerId: "credential", userId: DEMO_USER_ID, password: hash })
    .onConflictDoUpdate({ target: account.id, set: { password: hash } });
};

// idempotent: fixed ids and onConflictDoNothing, so a second run adds nothing
const insertDemo = async (email: string, data: ReturnType<typeof buildDemoData>) => {
  await ensureDemoUser(email);
  await db.insert(businessProfiles).values(data.profile).onConflictDoNothing();
  await db.insert(icps).values(data.icps).onConflictDoNothing();
  await db.insert(leadSearches).values(data.searches).onConflictDoNothing();
  await db.insert(leads).values(data.leads).onConflictDoNothing();
  await db.insert(leadSignals).values(data.signals).onConflictDoNothing();
  // evidence points at its analysis, so the analyses go first
  await db.insert(deepAnalyses).values(data.analyses).onConflictDoNothing();
  await db.insert(leadEvidence).values(data.evidence).onConflictDoNothing();
  await db.insert(outreachDrafts).values(data.drafts).onConflictDoNothing();
  await db.insert(leadEvents).values(data.events).onConflictDoNothing();
  return { seeded: true as const, email, counts: await countDemoRows() };
};

export const seedDemo = async (now = new Date()) => {
  const email = demoEmail();
  if (!email) return { seeded: false as const };
  return insertDemo(email, buildDemoData(now, demoReplay()));
};

// neon-http has no transactions: the demo is empty for the second between the delete and the seed, at 04:00
export const resetDemo = async ({ dryRun = false, now = new Date() } = {}) => {
  const email = demoEmail();
  if (!email) return { skipped: true as const };
  const before = await countDemoRows();
  if (dryRun) return { skipped: false as const, dryRun: true as const, before };
  // anything that would stop the seed fails here, while yesterday's demo is still whole
  await assertDemoOwnsEmail(email);
  const data = buildDemoData(now, demoReplay());
  // the searches cascade to their leads, and the leads to everything hanging off them
  await db.delete(leadSearches).where(eq(leadSearches.userId, DEMO_USER_ID));
  await db.delete(icps).where(eq(icps.userId, DEMO_USER_ID));
  await db.delete(businessProfiles).where(eq(businessProfiles.userId, DEMO_USER_ID));
  // every visit opens a session on the shared account: the expired ones go with the night's reset
  await db.delete(session).where(and(eq(session.userId, DEMO_USER_ID), lt(session.expiresAt, now)));
  const seeded = await insertDemo(email, data);
  return { skipped: false as const, dryRun: false as const, before, after: seeded.counts };
};
