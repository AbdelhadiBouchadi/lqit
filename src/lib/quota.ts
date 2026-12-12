import "server-only";

import { sql } from "drizzle-orm";

import { db } from "@/database";
import { moroccoDay } from "@/modules/business-profile/lib/draft-cap";
import type { QuotaKey } from "@/modules/deep-search/constants";

export interface QuotaClaim {
  key: QuotaKey;
  day: string;
  amount?: number;
  dailyCap?: number;
  monthlyCap?: number;
}

export const monthStartOf = (day: string) => `${day.slice(0, 7)}-01`;

// one statement: insert today's row, or add to it only while today and the month stay under their caps.
// Today's row is locked by the conflict, so two claims can't both take the last unit
export const claimQuotaSql = ({ key, day, amount = 1, dailyCap, monthlyCap }: QuotaClaim) => {
  const monthStart = monthStartOf(day);
  const earlierThisMonth = sql`(select coalesce(sum(q.count), 0) from quota_usage q where q.key = ${key} and q.day >= ${monthStart}::date and q.day < ${day}::date)`;
  const insertGuard = sql.join(
    [
      dailyCap === undefined ? sql`true` : sql`${amount} <= ${dailyCap}`,
      monthlyCap === undefined ? sql`true` : sql`${earlierThisMonth} + ${amount} <= ${monthlyCap}`,
    ],
    sql` and `,
  );
  const updateGuard = sql.join(
    [
      dailyCap === undefined ? sql`true` : sql`quota_usage.count + ${amount} <= ${dailyCap}`,
      monthlyCap === undefined ? sql`true` : sql`${earlierThisMonth} + quota_usage.count + ${amount} <= ${monthlyCap}`,
    ],
    sql` and `,
  );
  return sql`insert into quota_usage (day, key, count)
    select ${day}::date, ${key}, ${amount} where ${insertGuard}
    on conflict (day, key) do update set count = quota_usage.count + ${amount}, updated_at = now()
    where ${updateGuard}
    returning count`;
};

// never below zero: a give-back for a unit claimed before a reset can't make room that wasn't spent
export const releaseQuotaSql = ({ key, day, amount = 1 }: Pick<QuotaClaim, "key" | "day" | "amount">) =>
  sql`update quota_usage set count = greatest(0, count - ${amount}), updated_at = now() where day = ${day}::date and key = ${key}`;

export const monthTotalSql = (key: QuotaKey, day: string) =>
  sql`select coalesce(sum(count), 0)::int as total from quota_usage where key = ${key} and day >= ${monthStartOf(day)}::date and day <= ${day}::date`;

export const dayTotalSql = (key: QuotaKey, day: string) =>
  sql`select coalesce(sum(count), 0)::int as total from quota_usage where key = ${key} and day = ${day}::date`;

// true when the unit was taken; false means a cap was reached and nothing was written
export const claimQuota = async (key: QuotaKey, caps: { dailyCap?: number; monthlyCap?: number; amount?: number }, now = new Date()) => {
  const result = await db.execute<{ count: number }>(claimQuotaSql({ key, day: moroccoDay(now), ...caps }));
  return result.rows.length > 0;
};

export const releaseQuota = async (key: QuotaKey, { day, amount = 1 }: { day: string; amount?: number }) => {
  if (amount <= 0) return;
  await db.execute(releaseQuotaSql({ key, day, amount }));
};

// a session that ran longer than claimed adds the difference; caps are not checked after the fact
export const addQuota = async (key: QuotaKey, { day, amount }: { day: string; amount: number }) => {
  if (amount <= 0) return;
  await db.execute(sql`insert into quota_usage (day, key, count) values (${day}::date, ${key}, ${amount})
    on conflict (day, key) do update set count = quota_usage.count + ${amount}, updated_at = now()`);
};

export const quotaUsage = async (key: QuotaKey, now = new Date()) => {
  const day = moroccoDay(now);
  const [today, month] = await Promise.all([db.execute<{ total: number }>(dayTotalSql(key, day)), db.execute<{ total: number }>(monthTotalSql(key, day))]);
  return { today: Number(today.rows[0]?.total ?? 0), month: Number(month.rows[0]?.total ?? 0) };
};
