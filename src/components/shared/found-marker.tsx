import { useTranslations } from "next-intl";

import { cn } from "@/lib/utils";

interface Props {
  /** Inside a label that already says «Nouveau» (the status badge): hidden from screen readers. */
  decorative?: boolean;
  className?: string;
}

/**
 * The citron square that means "found": a new lead in a table, in the run's live list, in the «Nouveau» badge.
 * With the logo, the only place citron appears in the app UI (docs/06-ui.md §2). A fill, never text.
 */
export const FoundMarker = ({ decorative = false, className }: Props) => {
  const t = useTranslations("common.found");

  return (
    <span
      data-slot="found-marker"
      role={decorative ? undefined : "img"}
      aria-label={decorative ? undefined : t("label")}
      aria-hidden={decorative || undefined}
      className={cn(
        "inline-block size-2 shrink-0 rounded-[2px] bg-found shadow-[0_0_0_1px_color-mix(in_oklab,var(--found)_60%,var(--foreground))]",
        // The "found" moment: a short pop when the marker first appears (reduced motion: none).
        "motion-safe:animate-in motion-safe:fade-in-0 motion-safe:zoom-in-50 motion-safe:duration-300",
        className,
      )}
    />
  );
};
