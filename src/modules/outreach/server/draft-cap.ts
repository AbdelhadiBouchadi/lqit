import "server-only";

import { and, eq, isNull, lt, ne, or, sql } from "drizzle-orm";

import { APP_TIME_ZONE } from "@/constants";
import { db } from "@/database";
import { businessProfiles, outreachDrafts } from "@/database/schema";
import { env } from "@/env";
import { moroccoDay } from "@/modules/business-profile/lib/draft-cap";

import { DRAFT_DEADLINE_MS } from "../constants";

export const draftCap = () => env.DAILY_DRAFT_CAP_PER_USER;

const ownProfile = (userId: string) => eq(businessProfiles.userId, userId);

// one statement takes the attempt, so two clicks can't both pass the cap
export const claimDraftAttempt = async (userId: string, now: Date) => {
  const today = moroccoDay(now);
  await db.insert(businessProfiles).values({ userId }).onConflictDoNothing({ target: businessProfiles.userId });
  const [claimed] = await db
    .update(businessProfiles)
    .set({
      outreachDraftDay: today,
      outreachDraftCount: sql`case when ${businessProfiles.outreachDraftDay} = ${today} then ${businessProfiles.outreachDraftCount} + 1 else 1 end`,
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
    .set({ outreachDraftCount: sql`greatest(${businessProfiles.outreachDraftCount} - 1, 0)` })
    .where(and(ownProfile(userId), eq(businessProfiles.outreachDraftDay, moroccoDay(now))));

// the status guard matches once, so the attempt comes back once, and only to the day it was spent on
export const failDraft = async (userId: string, draftId: string) => {
  const result = await db.execute<{ id: string }>(sql`
    with failed as (
      update ${outreachDrafts} set status = 'failed', updated_at = now()
      from (select id, updated_at as claimed_at from ${outreachDrafts} where id = ${draftId} and user_id = ${userId} and status = 'drafting') as claimed
      where ${outreachDrafts.id} = claimed.id
      returning claimed.claimed_at
    )
    update ${businessProfiles} set outreach_draft_count = greatest(outreach_draft_count - 1, 0)
    from failed
    where ${businessProfiles.userId} = ${userId}
      and ${businessProfiles.outreachDraftDay} = (failed.claimed_at at time zone ${APP_TIME_ZONE})::date
    returning ${businessProfiles.id} as id`);
  return result.rows.length > 0;
};

// a run that died without writing back (killed machine, expired in the queue) would leave the sheet waiting
export const settleLostDrafts = async (userId: string, leadId: string, now: Date) => {
  const lost = await db
    .select({ id: outreachDrafts.id })
    .from(outreachDrafts)
    .where(
      and(
        eq(outreachDrafts.userId, userId),
        eq(outreachDrafts.leadId, leadId),
        eq(outreachDrafts.status, "drafting"),
        lt(outreachDrafts.updatedAt, new Date(now.getTime() - DRAFT_DEADLINE_MS)),
      ),
    );
  for (const draft of lost) await failDraft(userId, draft.id);
  return lost.length > 0;
};
