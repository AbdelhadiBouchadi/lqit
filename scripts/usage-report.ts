// what real runs spent over the last 30 days, to check each cap against the free limits; the demo is left out
import { sql } from "drizzle-orm";

import { db } from "@/database";
import { DEMO_USER_ID } from "@/database/demo-data";
import { env } from "@/env";

const DAYS = 30;
// free limits the caps protect: Gemini Flash-Lite requests a day, Browserbase browser seconds a month
const GEMINI_DAILY = 500;
const BROWSER_SECONDS_FREE = 3600;

const rowsOf = async (query: ReturnType<typeof sql>) => (await db.execute(query)).rows as Record<string, unknown>[];
const round = (value: unknown, digits = 1) => (value === null || value === undefined ? null : Math.round(Number(value) * 10 ** digits) / 10 ** digits);
const roundRow = (row: Record<string, unknown>) => Object.fromEntries(Object.entries(row).map(([key, value]) => [key, typeof value === "number" || (typeof value === "string" && /^-?\d+(\.\d+)?$/.test(value)) ? round(value) : value]));

// our own column names only, never input: safe to inline
const stat = (expression: string, label: string) =>
  sql.raw(`avg(${expression}) as "${label} avg", percentile_cont(0.9) within group (order by ${expression}) as "${label} p90"`);

const main = async () => {
  const since = sql`now() - make_interval(days => ${DAYS})`;
  const searchWhere = sql`s.status = 'completed' and s.created_at > ${since} and s.user_id <> ${DEMO_USER_ID}`;

  const [searches] = await rowsOf(sql`
    select count(*)::int as "searches",
      ${stat("ai_requests", "ai")}, ${stat("input_tokens + output_tokens", "tokens")}, ${stat("overpass_requests", "overpass")},
      ${stat("pages_fetched", "pages")}, ${stat("sites_checked", "sites")}, ${stat("extract(epoch from ended_at - started_at)", "seconds")},
      count(*) filter (where sources ? 'osm')::int as "osm top-ups",
      count(*) filter (where jsonb_array_length(providers_used) > 1 or not providers_used ? 'google')::int as "fell back"
    from lead_searches s where ${searchWhere}`);
  const providers = await rowsOf(sql`
    select provider, count(*)::int as searches
    from lead_searches s, jsonb_array_elements_text(s.providers_used) as provider
    where ${searchWhere} group by provider order by searches desc`);
  const [reach] = await rowsOf(sql`
    select count(*)::int as leads,
      round(100.0 * count(*) filter (where l.website is not null) / nullif(count(*), 0), 1) as "with website %",
      round(100.0 * count(*) filter (where jsonb_array_length(l.social_links) > 0) / nullif(count(*), 0), 1) as "with social %"
    from leads l join lead_searches s on s.id = l.search_id where ${searchWhere}`);
  // a failed run spends before it fails: the projection averages over every run that spent, not only the completed ones
  const [spent] = await rowsOf(sql`
    select count(*)::int as "runs", count(*) filter (where s.status = 'failed')::int as "failed",
      ${stat("ai_requests", "ai")}, ${stat("input_tokens + output_tokens", "tokens")}, ${stat("pages_fetched", "pages")}
    from lead_searches s where s.status in ('completed', 'failed') and s.created_at > ${since} and s.user_id <> ${DEMO_USER_ID}`);

  const deepWhere = sql`d.created_at > ${since} and d.user_id <> ${DEMO_USER_ID}`;
  const [deep] = await rowsOf(sql`
    select count(*)::int as analyses, ${stat("browser_seconds", "browser s")}, ${stat("ai_requests", "ai")}
    from deep_analyses d where ${deepWhere} and d.status in ('done', 'expired', 'canceled', 'failed')`);
  const deepStatus = await rowsOf(sql`select status, count(*)::int as analyses from deep_analyses d where ${deepWhere} group by status order by analyses desc`);

  const drafts = await rowsOf(sql`
    select (created_at at time zone 'Africa/Casablanca')::date::text as day, count(*)::int as drafts
    from outreach_drafts where created_at > ${since} and user_id <> ${DEMO_USER_ID} group by 1 order by 1`);
  const quota = await rowsOf(sql`
    select key, sum(count)::int as "this month"
    from quota_usage where day >= date_trunc('month', now() at time zone 'Africa/Casablanca')::date and key not like '%:month'
    group by key order by key`);

  console.info(`\nSearches completed in the last ${DAYS} days`);
  console.table(searches ? [roundRow(searches)] : []);
  console.info("Providers that answered");
  console.table(providers);
  console.info("Leads found by those searches");
  console.table(reach ? [roundRow(reach)] : []);
  console.info("Every search that spent, completed or failed");
  console.table(spent ? [roundRow(spent)] : []);
  console.info("Deep searches that spent, failed ones included");
  console.table(deep ? [roundRow(deep)] : []);
  console.table(deepStatus);
  console.info("Outreach drafts per day");
  console.table(drafts);
  console.info("App-wide counters this month (quota_usage)");
  console.table(quota);

  const aiPerSearch = Number(spent?.["ai avg"] ?? 0);
  const aiPerDeep = Number(deep?.["ai avg"] ?? 0);
  const secondsPerDeep = Number(deep?.["browser s avg"] ?? 0);
  console.info("Caps at full use, against the free limits");
  console.table([
    { budget: "model requests a day, searches and deep searches only", "at the caps": Math.round(env.DAILY_RUN_CAP_GLOBAL * aiPerSearch + env.DEEP_DAILY_CAP_GLOBAL * aiPerDeep), "free limit": GEMINI_DAILY },
    { budget: "browser seconds a month", "at the caps": Math.round(env.DEEP_MONTHLY_CAP * secondsPerDeep), "free limit": BROWSER_SECONDS_FREE, cap: env.BROWSER_SECONDS_MONTHLY_CAP },
  ]);
  // drafts have a per-user cap but no app-wide one, so nothing here bounds their share of the free requests
  console.info("Drafts also call the model and are not in that subtotal: it can't show the whole app stays under the free limit.");
};

main().catch((error: unknown) => {
  console.error("Usage report failed:", error);
  process.exitCode = 1;
});
