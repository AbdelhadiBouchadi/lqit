import { and, desc, eq, gte, ilike, inArray, or, type SQL, sql } from "drizzle-orm";

import { leads } from "@/database/schema";

import type { LeadSort } from "../constants";
import type { LeadFilters } from "../schemas";

// % and _ typed by the user are letters, not wildcards
export const likePattern = (search: string) => `%${search.replace(/[\\%_]/g, (char) => `\\${char}`)}%`;

// a lead must carry every listed signal, wanted or not: an unwanted signal is still a signal found.
// the subquery names its table by hand: the relational query rewrites every drizzle column to the root alias
const hasAllSignals = (userId: string, signals: LeadFilters["signals"]) =>
  sql`(select count(distinct ls.kind) from lead_signals ls where ls.lead_id = ${leads.id} and ls.user_id = ${userId} and ls.kind in (${sql.join(
    signals.map((kind) => sql`${kind}`),
    sql`, `,
  )})) = ${signals.length}`;

// the same where for the list, its count, the neighbours and the export
export const leadsWhere = (userId: string, filters: LeadFilters): SQL =>
  and(
    eq(leads.userId, userId),
    filters.search ? or(ilike(leads.companyName, likePattern(filters.search)), ilike(leads.domain, likePattern(filters.search))) : undefined,
    filters.minScore > 0 ? gte(leads.score, filters.minScore) : undefined,
    filters.signals.length > 0 ? hasAllSignals(userId, [...new Set(filters.signals)]) : undefined,
    filters.statuses.length > 0 ? inArray(leads.status, filters.statuses) : undefined,
    filters.icpId ? eq(leads.icpId, filters.icpId) : undefined,
    filters.source ? eq(leads.source, filters.source) : undefined,
    filters.searchId ? eq(leads.searchId, filters.searchId) : undefined,
  ) as SQL;

// newest first breaks ties, the id keeps paging stable
export const leadsOrderBy = (sort: LeadSort): SQL[] => {
  const newest = [desc(leads.createdAt), desc(leads.id)];
  if (sort === "fit") return [desc(leads.fitScore), ...newest];
  if (sort === "need") return [desc(leads.needScore), ...newest];
  if (sort === "recent") return newest;
  return [desc(leads.score), ...newest];
};

export type NeighborRow = {
  total: number | string;
  position: number | string | null;
  prev_id: string | null;
  next_id: string | null;
};

// a lead that left the filter (its status changed) has no position: the arrows hide, the count stays
export const toNeighbors = (row: NeighborRow | undefined) => ({
  total: Number(row?.total ?? 0),
  position: row?.position === null || row?.position === undefined ? null : Number(row.position),
  prevId: row?.prev_id ?? null,
  nextId: row?.next_id ?? null,
});
