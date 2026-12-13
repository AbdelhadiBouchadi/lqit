import { TRPCError } from "@trpc/server";
import { and, asc, count, desc, eq, inArray, type SQL, sql } from "drizzle-orm";

import { db } from "@/database";
import { deepAnalyses, icps, leadEvents, leadEvidence, leads, leadSearches } from "@/database/schema";
import { isDemoUser } from "@/lib/demo";
import { createTRPCRouter, protectedProcedure } from "@/trpc/init";

import { LEADS_PAGE_SIZE, type LeadStatus } from "../constants";
import { filtersOf } from "../lib/filter-state";
import { leadsOrderBy, leadsWhere, type NeighborRow, toNeighbors } from "../lib/filters";
import { isFictitiousPlace } from "../lib/fictitious";
import { compareSignals } from "../lib/signal-grade";
import {
  leadExportSchema,
  leadGetManySchema,
  leadIdSchema,
  leadIdsSchema,
  leadNeighborsSchema,
  leadUpdateStatusManySchema,
  leadUpdateStatusSchema,
} from "../schemas";
import { buildLeadsCsv, exportRows } from "./export";

const ownLead = (userId: string, id: string) => and(eq(leads.userId, userId), eq(leads.id, id));
const ownLeads = (userId: string, ids: readonly string[]) => and(eq(leads.userId, userId), inArray(leads.id, [...ids]));

const notFound = () => new TRPCError({ code: "NOT_FOUND", message: "errors.leads.notFound" });

const signalColumns = { id: true, kind: true, points: true, params: true, summaryKey: true, summaryParams: true } as const;

// written after the status change it records: a lost event is acceptable, a failed save of a saved status is not
export const recordStatusChanges = async (userId: string, changes: readonly { id: string; from: LeadStatus; to: LeadStatus }[]) => {
  const rows = changes
    .filter((change) => change.from !== change.to)
    .map((change) => ({ userId, leadId: change.id, type: "status_changed" as const, fromStatus: change.from, toStatus: change.to }));
  if (rows.length === 0) return;
  try {
    await db.insert(leadEvents).values(rows);
  } catch (error) {
    console.error("lead history not written", { leadIds: rows.map((row) => row.leadId), error });
  }
};

// one statement reads the old status under a row lock and writes the new one: two tabs can't both see the same «before»
const setStatus = (userId: string, ids: readonly string[], status: LeadStatus) => {
  const before = db
    .select({ id: leads.id, previous: sql<LeadStatus>`${leads.status}`.as("previous") })
    .from(leads)
    .where(ownLeads(userId, ids))
    .for("update")
    .as("before");
  return db
    .update(leads)
    .set({ status })
    .from(before)
    .where(and(eq(leads.userId, userId), eq(leads.id, before.id)))
    .returning({ id: leads.id, status: leads.status, companyName: leads.companyName, previousStatus: before.previous });
};

export const leadsRouter = createTRPCRouter({
  getMany: protectedProcedure.input(leadGetManySchema).query(async ({ ctx, input }) => {
    const userId = ctx.auth.user.id;
    const { page, ...filters } = input;
    const where = leadsWhere(userId, filters);
    const [rows, [filtered], [all]] = await Promise.all([
      db.query.leads.findMany({
        where,
        orderBy: leadsOrderBy(filters.sort),
        limit: LEADS_PAGE_SIZE,
        offset: (page - 1) * LEADS_PAGE_SIZE,
        columns: {
          id: true,
          companyName: true,
          domain: true,
          neighbourhood: true,
          locality: true,
          cityKey: true,
          fitScore: true,
          needScore: true,
          score: true,
          status: true,
          source: true,
          createdAt: true,
        },
        with: { signals: { columns: signalColumns } },
        // the browser icon after the name: the last analysis that reached the lead's pages
        extras: (table, { sql: raw }) => ({
          analysedAt: raw<string | null>`(select max(d.ended_at) from deep_analyses d where d.lead_id = ${table.id} and d.user_id = ${table.userId} and d.status in ('done', 'expired', 'canceled') and d.pages_visited > 0)`.as("analysed_at"),
        }),
      }),
      db.select({ total: count() }).from(leads).where(where),
      // the header counts every lead, whatever the filters
      db
        .select({ total: count(), fresh: sql<number>`count(*) filter (where ${leads.status} = 'new')`.mapWith(Number) })
        .from(leads)
        .where(eq(leads.userId, userId)),
    ]);
    const total = filtered?.total ?? 0;
    return {
      items: rows.map(({ analysedAt, ...row }) => ({ ...row, analysedAt: analysedAt ? new Date(analysedAt) : null, signals: [...row.signals].sort(compareSignals) })),
      total,
      totalPages: Math.max(1, Math.ceil(total / LEADS_PAGE_SIZE)),
      allCount: all?.total ?? 0,
      newCount: all?.fresh ?? 0,
    };
  }),

  getOne: protectedProcedure.input(leadIdSchema).query(async ({ ctx, input }) => {
    // null, not NOT_FOUND: the page shows «introuvable» for another user's id or a deleted lead
    const row = await db.query.leads.findFirst({
      where: ownLead(ctx.auth.user.id, input.id),
      columns: { userId: false, updatedAt: false },
      with: {
        signals: { columns: { ...signalColumns, sourceKind: true, url: true, detectedAt: true } },
        evidence: {
          columns: { id: true, signalId: true, url: true, excerpt: true, highlight: true, fetchedAt: true, deepAnalysisId: true, findingKey: true },
          // the image itself is loaded on demand; the page only needs to know there is one
          extras: (table, { sql: raw }) => ({ hasScreenshot: raw<boolean>`(${table.screenshot} is not null)`.as("has_screenshot") }),
          orderBy: (evidence, { asc: ascending }) => [ascending(evidence.fetchedAt)],
        },
        events: {
          columns: { id: true, type: true, fromStatus: true, toStatus: true, params: true, createdAt: true },
          orderBy: (event, { desc: descending }) => [descending(event.createdAt), descending(event.id)],
          limit: 30,
        },
        search: { columns: { id: true, icpSnapshot: true, createdAt: true } },
        icp: { columns: { id: true, name: true } },
      },
      // the same badge rule as the list: a later failed analysis doesn't take it away
      extras: (table, { sql: raw }) => ({
        analysedAt: raw<string | null>`(select max(d.ended_at) from deep_analyses d where d.lead_id = ${table.id} and d.user_id = ${table.userId} and d.status in ('done', 'expired', 'canceled') and d.pages_visited > 0)`.as("analysed_at"),
      }),
    });
    if (!row) return null;
    const { search, analysedAt, overtureId, ...lead } = row;
    const lastAnalysis = await db.query.deepAnalyses.findFirst({
      where: and(eq(deepAnalyses.userId, ctx.auth.user.id), eq(deepAnalyses.leadId, row.id)),
      columns: { id: true, batchId: true, searchId: true, status: true, browserSeconds: true, pagesVisited: true, scoreBefore: true, scoreAfter: true, startedAt: true, endedAt: true, errorKey: true },
      orderBy: [desc(deepAnalyses.createdAt), desc(deepAnalyses.id)],
    });
    return {
      ...lead,
      // the page shows «Exemple fictif» and plain text instead of links to places that don't exist
      fictitious: isFictitiousPlace({ overtureId, osmId: lead.osmId }),
      analysedAt: analysedAt ? new Date(analysedAt) : null,
      lastAnalysis: lastAnalysis ? { ...lastAnalysis, evidenceAdded: lead.evidence.filter((item) => item.deepAnalysisId === lastAnalysis.id).length } : null,
      signals: [...lead.signals].sort(compareSignals),
      search: search ? { id: search.id, name: search.icpSnapshot.name, createdAt: search.createdAt } : null,
    };
  }),

  // a data url, asked for when the card scrolls into view: the screenshots stay out of getOne
  getEvidenceScreenshot: protectedProcedure.input(leadIdSchema).query(async ({ ctx, input }) => {
    const [row] = await db
      .select({ screenshot: leadEvidence.screenshot })
      .from(leadEvidence)
      .where(and(eq(leadEvidence.userId, ctx.auth.user.id), eq(leadEvidence.id, input.id)));
    if (!row?.screenshot) return null;
    return `data:image/jpeg;base64,${row.screenshot.toString("base64")}`;
  }),

  getNeighbors: protectedProcedure.input(leadNeighborsSchema).query(async ({ ctx, input }) => {
    const { id, ...filters } = input;
    const order = sql.join(leadsOrderBy(filters.sort), sql`, `);
    // one statement: the filtered list numbered once, then the row for this lead, or none if it left the filter
    const result = await db.execute<NeighborRow>(sql`
      with ordered as (
        select ${leads.id} as id,
          row_number() over (order by ${order}) as position,
          lag(${leads.id}) over (order by ${order}) as prev_id,
          lead(${leads.id}) over (order by ${order}) as next_id
        from ${leads}
        where ${leadsWhere(ctx.auth.user.id, filters)}
      )
      select (select count(*) from ordered) as total, o.position, o.prev_id, o.next_id
      from (select 1) as one
      left join ordered o on o.id = ${id}`);
    return toNeighbors(result.rows[0]);
  }),

  getFilterOptions: protectedProcedure.query(async ({ ctx }) => {
    const userId = ctx.auth.user.id;
    const [icpRows, searchRows] = await Promise.all([
      db.query.icps.findMany({
        where: and(eq(icps.userId, userId), eq(icps.status, "active")),
        columns: { id: true, name: true },
        orderBy: [asc(icps.name)],
      }),
      db.query.leadSearches.findMany({
        where: eq(leadSearches.userId, userId),
        columns: { id: true, icpSnapshot: true, createdAt: true, leadsNew: true },
        orderBy: [desc(leadSearches.createdAt), desc(leadSearches.id)],
        limit: 50,
      }),
    ]);
    return {
      icps: icpRows,
      searches: searchRows.map((search) => ({ id: search.id, name: search.icpSnapshot.name, createdAt: search.createdAt })),
    };
  }),

  updateStatus: protectedProcedure.input(leadUpdateStatusSchema).mutation(async ({ ctx, input }) => {
    const userId = ctx.auth.user.id;
    const [row] = await setStatus(userId, [input.id], input.status);
    if (!row) throw notFound();
    await recordStatusChanges(userId, [{ id: row.id, from: row.previousStatus, to: row.status }]);
    return row;
  }),

  updateStatusMany: protectedProcedure.input(leadUpdateStatusManySchema).mutation(async ({ ctx, input }) => {
    const userId = ctx.auth.user.id;
    const rows = await setStatus(userId, input.ids, input.status);
    if (rows.length === 0) throw notFound();
    await recordStatusChanges(
      userId,
      rows.map((row) => ({ id: row.id, from: row.previousStatus, to: row.status })),
    );
    return { count: rows.length, status: input.status };
  }),

  // signals, evidence, events and drafts go with it through the foreign keys
  remove: protectedProcedure.input(leadIdSchema).mutation(async ({ ctx, input }) => {
    const [row] = await db.delete(leads).where(ownLead(ctx.auth.user.id, input.id)).returning({ id: leads.id, companyName: leads.companyName });
    if (!row) throw notFound();
    return row;
  }),

  removeMany: protectedProcedure.input(leadIdsSchema).mutation(async ({ ctx, input }) => {
    const rows = await db.delete(leads).where(ownLeads(ctx.auth.user.id, input.ids)).returning({ id: leads.id });
    if (rows.length === 0) throw notFound();
    return { count: rows.length };
  }),

  // a mutation, not a query: the file is built on demand and never cached in the browser
  export: protectedProcedure.input(leadExportSchema).mutation(async ({ ctx, input }) => {
    const userId = ctx.auth.user.id;
    const demo = isDemoUser(ctx.auth.user);
    if (input.mode === "selection") return buildLeadsCsv(await exportRows(ownLeads(userId, input.ids) as SQL, leadsOrderBy("score")), new Date(), demo);
    const filters = filtersOf(input);
    return buildLeadsCsv(await exportRows(leadsWhere(userId, filters), leadsOrderBy(filters.sort)), new Date(), demo);
  }),
});
