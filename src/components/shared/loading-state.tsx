import { useTranslations } from "next-intl";

import { Skeleton } from "@/components/ui/skeleton";
import { Spinner } from "@/components/ui/spinner";
import { cn } from "@/lib/utils";

interface Props {
  /** table: skeleton rows shaped like the list (leads-loading.png). panel: a centred spinner. */
  variant?: "table" | "panel";
  /** Table variant only. */
  rows?: number;
  columns?: number;
  className?: string;
}

// Fixed widths, so the server and client render the same skeleton (no Math.random).
const ROW_WIDTHS = ["70%", "55%", "64%", "48%", "60%", "52%", "67%", "58%"];

/** The one way to show loading: a view's `<Suspense fallback>`. */
export const LoadingState = ({ variant = "table", rows = 5, columns = 4, className }: Props) => {
  const t = useTranslations("common.states");

  if (variant === "panel") {
    return (
      <div
        role="status"
        aria-live="polite"
        className={cn("flex min-h-40 items-center justify-center rounded-xl border bg-card", className)}
      >
        <Spinner aria-label={t("loading")} className="size-5 text-primary" />
      </div>
    );
  }

  return (
    <div role="status" aria-live="polite" aria-busy className={cn("overflow-hidden rounded-xl border bg-card", className)}>
      <span className="sr-only">{t("loading")}</span>
      <div aria-hidden className="flex h-9 items-center gap-6 border-b px-2.5">
        {Array.from({ length: columns }, (_, column) => (
          <Skeleton key={column} className={cn("h-2.5", column === 0 ? "w-24" : "w-14")} />
        ))}
      </div>
      {Array.from({ length: rows }, (_, row) => {
        const width = ROW_WIDTHS[row % ROW_WIDTHS.length];
        return (
          <div aria-hidden key={row} className="flex h-[45px] items-center gap-6 border-b px-2.5 last:border-0">
            <div className="grid flex-[2] gap-1.5">
              <Skeleton className="h-3" style={{ width }} />
              <Skeleton className="h-2.5" style={{ width: `calc(${width} - 20%)` }} />
            </div>
            {Array.from({ length: Math.max(0, columns - 1) }, (_, column) => (
              <Skeleton key={column} className={cn("flex-1", column === 1 ? "h-[22px] max-w-[38px]" : "h-3 max-w-[70px]")} />
            ))}
          </div>
        );
      })}
    </div>
  );
};
