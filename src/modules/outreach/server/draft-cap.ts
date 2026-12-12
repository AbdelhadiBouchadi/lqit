import "server-only";

import { and, eq, isNull, lt, ne, or, sql } from "drizzle-orm";

import { db } from "@/database";
import { businessProfiles, outreachDrafts } from "@/database/schema";
import { env } from "@/env";
import { moroccoDay } from "@/modules/business-profile/lib/draft-cap";

import { DRAFT_DEADLINE_MS } from "../constants";

export const draftCap = () => env.DAILY_DRAFT_CAP_PER_USER;

const ownProfile = (userId: string) => eq(businessProfiles.userId, userId);

// the profile drafter reads updated_at as its claim clock: outreach bookkeeping must not move it
const keepProfileClock = { updatedAt: sql`${businessProfiles.updatedAt}` };

// a draft's updated_at is the claim time of its current generation; ms precision, like the Date that wrote it
export const claimedAtMatches = (claimedAt: Date) =>
  sql`date_trunc('milliseconds', ${outreachDrafts.updatedAt}) = ${claimedAt.toISOString()}::timestamptz`;

// one statement takes the attempt, so two clicks can't both pass the cap
export const claimDraftAttempt = async (userId: string, now: Date) => {
  // 0 switches drafts off
  if (draftCap() <= 0) return false;
  const today = moroccoDay(now);
  await db.insert(businessProfiles).values({ userId }).onConflictDoNothing({ target: businessProfiles.userId });
  const [claimed] = await db
    .update(businessProfiles)
    .set({
      outreachDraftDay: today,
      outreachDraftCount: sql`case when ${businessProfiles.outreachDraftDay} = ${today} then ${businessProfiles.outreachDraftCount} + 1 else 1 end`,
      ...keepProfileClock,
    })
    .where(
      and(
        ownProfile(userId),
        or(
          isNull(businessProfiles.outreachDraftDay),
          ne(businessProfiles.outreachDraftDay, today),
          lt(businessProfiles.outreachDraftCount, draftCap()),
        ),
      ),
    )
    .returning({ id: businessProfiles.id });
  return Boolean(claimed);
};

// the claim itself was taken but no row was written: hand it straight back
export const releaseDraftAttempt = (userId: string, now: Date) =>
  db
    .update(businessProfiles)
    .set({ outreachDraftCount: sql`greatest(${businessProfiles.outreachDraftCount} - 1, 0)`, ...keepProfileClock })
    .where(and(ownProfile(userId), eq(businessProfiles.outreachDraftDay, moroccoDay(now))));

// only the generation claimed at `claimedAt` can fail, once: its attempt goes back to the day it was spent on
export const failDraft = async (userId: string, draftId: string, claimedAt: Date) => {
  const result = await db.execute<{ id: string }>(sql`
    with failed as (
      update ${outreachDrafts} set status = 'failed', updated_at = now()
      where ${outreachDrafts.id} = ${draftId}
        and ${outreachDrafts.userId} = ${userId}
        and ${outreachDrafts.status} = 'drafting'
        and ${claimedAtMatches(claimedAt)}
      returning ${outreachDrafts.id}
    )
    update ${businessProfiles} set outreach_draft_count = greatest(outreach_draft_count - 1, 0)
    from failed
    where ${businessProfiles.userId} = ${userId} and ${businessProfiles.outreachDraftDay} = ${moroccoDay(claimedAt)}
    returning ${businessProfiles.id} as id`);
  return result.rows.length > 0;
};

// a run that died without writing back (killed machine, expired in the queue) would leave the sheet waiting
export const settleLostDrafts = async (userId: string, leadId: string, now: Date) => {
  const lost = await db
    .select({ id: outreachDrafts.id, claimedAt: outreachDrafts.updatedAt })
    .from(outreachDrafts)
    .where(
      and(
        eq(outreachDrafts.userId, userId),
        eq(outreachDrafts.leadId, leadId),
        eq(outreachDrafts.status, "drafting"),
        lt(outreachDrafts.updatedAt, new Date(now.getTime() - DRAFT_DEADLINE_MS)),
      ),
    );
  for (const draft of lost) await failDraft(userId, draft.id, draft.claimedAt);
  return lost.length > 0;
};
