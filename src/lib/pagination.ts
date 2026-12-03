/** Pure pagination maths for DataPagination. The page itself lives in the URL (nuqs); nothing here holds state. */

export type PageItem = number | "ellipsis-start" | "ellipsis-end";

/** A page number kept inside 1…totalPages (1 when there are no pages). */
export const clampPage = (page: number, totalPages: number): number => {
  if (!Number.isFinite(page) || totalPages < 1) return 1;
  return Math.min(Math.max(1, Math.trunc(page)), totalPages);
};

/** «1 à 10 sur 37»: the 1-based range shown on `page`. `from` is 0 when there is nothing to show. */
export const getPageRange = ({ page, pageSize, total }: { page: number; pageSize: number; total: number }) => {
  if (total <= 0 || pageSize <= 0) return { from: 0, to: 0 };
  const current = clampPage(page, Math.ceil(total / pageSize));
  const from = (current - 1) * pageSize + 1;
  return { from, to: Math.min(current * pageSize, total) };
};

/**
 * The numbered buttons: always the first and last page, `siblings` pages around the current one, and an ellipsis
 * where pages are skipped. Seven slots or fewer show every page (1 2 3 4 5 6 7).
 */
export const getPageItems = (page: number, totalPages: number, siblings = 1): PageItem[] => {
  if (totalPages <= 0) return [];
  const current = clampPage(page, totalPages);
  const slots = siblings * 2 + 5; // first, last, current, two ellipses
  if (totalPages <= slots) return Array.from({ length: totalPages }, (_, i) => i + 1);

  const start = Math.max(2, current - siblings);
  const end = Math.min(totalPages - 1, current + siblings);
  const showStartEllipsis = start > 3;
  const showEndEllipsis = end < totalPages - 2;

  // Keep the count stable: near an edge, the window grows instead of leaving a lone ellipsis for one page.
  const windowStart = showStartEllipsis ? (showEndEllipsis ? start : totalPages - (slots - 3)) : 2;
  const windowEnd = showEndEllipsis ? (showStartEllipsis ? end : slots - 2) : totalPages - 1;

  const middle = Array.from({ length: windowEnd - windowStart + 1 }, (_, i) => windowStart + i);
  return [
    1,
    ...(showStartEllipsis ? (["ellipsis-start"] as const) : []),
    ...middle,
    ...(showEndEllipsis ? (["ellipsis-end"] as const) : []),
    totalPages,
  ];
};
