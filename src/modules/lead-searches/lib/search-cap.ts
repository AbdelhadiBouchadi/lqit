import { moroccoDay } from "@/modules/business-profile/lib/draft-cap";

import type { LeadSearchStatus } from "../constants";

interface CapRow {
  status: LeadSearchStatus;
  countsTowardCap: boolean;
  createdAt: Date;
}

// a failed search and one that ended with no lead give their attempt back; a canceled one spent quota and keeps it
export const countsTowardCap = (row: Pick<CapRow, "status" | "countsTowardCap">) => row.countsTowardCap && row.status !== "failed";

// the same rule the SQL count applies, for tests and the launch page
export const searchesUsedToday = (rows: readonly CapRow[], now: Date) => {
  const today = moroccoDay(now);
  return rows.filter((row) => countsTowardCap(row) && moroccoDay(row.createdAt) === today).length;
};
