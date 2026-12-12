import "server-only";

import { type SQL, sql, type SQLWrapper } from "drizzle-orm";

import { APP_TIME_ZONE } from "@/constants";
import { db } from "@/database";
import { moroccoDay } from "@/modules/business-profile/lib/draft-cap";
import { monthKey, type QuotaKey } from "@/modules/deep-search/constants";

export interface QuotaClaim {
  key: QuotaKey;
  day: string;
  amount?: number;
  dailyCap?: number;
  monthlyCap?: number;
  // one more condition on the claim; false moves no unit at all
  guard?: SQL;
}

export const monthStartOf = (day: string) => `${day.slice(0, 7)}-01`;
const nextMonthOf = (day: string) => {
  const [year, month] = day.split("-").map(Number) as [number, number];
  return new Date(Date.UTC(year, month, 1)).toISOString().slice(0, 10);
};

export { monthKey };

const dayRowsOfMonth = (key: QuotaKey, day: string) =>
  sql`(select coalesce(sum(q.count), 0)::int from quota_usage q where q.key = ${key} and q.day >= ${monthStartOf(day)}::date and q.day < ${nextMonthOf(day)}::date)`;
const monthRowExists = (key: QuotaKey, day: string) =>
  sql`exists (select 1 from quota_usage q where q.key = ${monthKey(key)} and q.day = ${monthStartOf(day)}::date)`;

// m takes the month, then d takes the day only if m did; a refused month writes nothing at all.
// The month row is created from the month's day rows, so a month that began before this row existed still counts
export const claimCtes = ({ key, day, amount = 1, dailyCap, monthlyCap, guard }: QuotaClaim) => {
  const monthStart = monthStartOf(day);
  const withGuard = (condition: SQL) => (guard ? sql`(${condition}) and ${guard}` : condition);
  const seedGuard = withGuard(monthlyCap === undefined ? sql`true` : sql`${monthRowExists(key, day)} or ${dayRowsOfMonth(key, day)} + ${amount} <= ${monthlyCap}`);
  const monthGuard = withGuard(monthlyCap === undefined ? sql`true` : sql`quota_usage.count + ${amount} <= ${monthlyCap}`);
  const dayInsertGuard = dailyCap === undefined ? sql`true` : sql`${amount} <= ${dailyCap}`;
  const dayGuard = dailyCap === undefined ? sql`true` : sql`quota_usage.count + ${amount} <= ${dailyCap}`;
  return sql`m as (
      insert into quota_usage (day, key, count)
      select ${monthStart}::date, ${monthKey(key)}, ${dayRowsOfMonth(key, day)} + ${amount} where ${seedGuard}
      on conflict (day, key) do update set count = quota_usage.count + ${amount}, updated_at = now()
      where ${monthGuard}
      returning count
    ),
    d as (
      insert into quota_usage (day, key, count)
      select ${day}::date, ${key}, ${amount} where exists (select 1 from m) and ${dayInsertGuard}
      on conflict (day, key) do update set count = quota_usage.count + ${amount}, updated_at = now()
      where ${dayGuard}
      returning count
    )`;
};

export const claimQuotaSql = (claim: QuotaClaim) =>
  sql`with ${claimCtes(claim)} select exists (select 1 from m) as month, exists (select 1 from d) as day`;

export const releaseMonthSql = ({ key, day, amount = 1 }: Pick<QuotaClaim, "key" | "day" | "amount">) =>
  sql`update quota_usage set count = greatest(0, count - ${amount}), updated_at = now() where day = ${monthStartOf(day)}::date and key = ${monthKey(key)}`;

// never below zero: a give-back for a unit claimed before a reset can't make room that wasn't spent
export const releaseQuotaSql = ({ key, day, amount = 1 }: Pick<QuotaClaim, "key" | "day" | "amount">) =>
  sql`update quota_usage set count = greatest(0, count - ${amount}), updated_at = now()
    where (day = ${day}::date and key = ${key}) or (day = ${monthStartOf(day)}::date and key = ${monthKey(key)})`;

// a session that ran longer than claimed adds the difference; caps are not checked after the fact
export const addQuotaSql = ({ key, day, amount }: { key: QuotaKey; day: string; amount: number }) =>
  sql`insert into quota_usage (day, key, count)
    select ${day}::date, ${key}, ${amount}
    union all select ${monthStartOf(day)}::date, ${monthKey(key)}, ${dayRowsOfMonth(key, day)} + ${amount}
    on conflict (day, key) do update set count = quota_usage.count + ${amount}, updated_at = now()`;

// the month row once it exists; before that, the sum of the month's day rows
export const monthTotalSql = (key: QuotaKey, day: string) =>
  sql`select coalesce((select q.count from quota_usage q where q.key = ${monthKey(key)} and q.day = ${monthStartOf(day)}::date), ${dayRowsOfMonth(key, day)})::int as total`;

export const dayTotalSql = (key: QuotaKey, day: string) =>
  sql`select coalesce(sum(count), 0)::int as total from quota_usage where key = ${key} and day = ${day}::date`;

// gives back one unit per row that `moved` returned, on the day the row was created, in the same statement as the move:
// a row that didn't change gives nothing back, and a give-back can't be lost after the change. `moved` returns created_at
export const settleSql = ({ moved, key }: { moved: SQLWrapper | SQL; key: QuotaKey }) =>
  // getSQL(): an embedded query builder would be wrapped in parentheses, and «as ((update …))» is not valid
  sql`with moved as (${moved.getSQL()}),
    days as (select (created_at at time zone ${APP_TIME_ZONE})::date as day, count(*)::int as n from moved group by 1),
    months as (select date_trunc('month', day)::date as day, sum(n)::int as n from days group by 1),
    day_rows as (
      update quota_usage q set count = greatest(0, q.count - days.n), updated_at = now() from days
      where q.key = ${key} and q.day = days.day returning q.day
    ),
    month_rows as (
      update quota_usage q set count = greatest(0, q.count - months.n), updated_at = now() from months
      where q.key = ${monthKey(key)} and q.day = months.day returning q.day
    )
    select * from moved`;

// true when the unit was taken; false means a cap was reached and nothing stays written
export const claimQuota = async (key: QuotaKey, caps: { dailyCap?: number; monthlyCap?: number; amount?: number }, now = new Date()) => {
  const day = moroccoDay(now);
  const result = await db.execute<{ month: boolean; day: boolean }>(claimQuotaSql({ key, day, ...caps }));
  const [claim] = result.rows;
  if (claim?.month && !claim.day) await db.execute(releaseMonthSql({ key, day, amount: caps.amount }));
  return !!claim?.month && !!claim.day;
};

export const releaseQuota = async (key: QuotaKey, { day, amount = 1 }: { day: string; amount?: number }) => {
  if (amount <= 0) return;
  await db.execute(releaseQuotaSql({ key, day, amount }));
};

export const addQuota = async (key: QuotaKey, { day, amount }: { day: string; amount: number }) => {
  if (amount <= 0) return;
  await db.execute(addQuotaSql({ key, day, amount }));
};

export const quotaUsage = async (key: QuotaKey, now = new Date()) => {
  const day = moroccoDay(now);
  const [today, month] = await Promise.all([db.execute<{ total: number }>(dayTotalSql(key, day)), db.execute<{ total: number }>(monthTotalSql(key, day))]);
  return { today: Number(today.rows[0]?.total ?? 0), month: Number(month.rows[0]?.total ?? 0) };
};
