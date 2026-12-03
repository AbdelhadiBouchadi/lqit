import { useTranslations } from "next-intl";

import { cn } from "@/lib/utils";
import { getScoreBand, type ScoreBand } from "@/lib/score-band";

interface Props {
  /** 0–100, or null while the lead is still being scored. */
  score: number | null;
  /** sm: the table badge. lg: the lead page's big figure with «sur 100». */
  size?: "sm" | "lg";
  className?: string;
}

const SMALL_BAND_CLASSES: Record<ScoreBand, string> = {
  high: "bg-primary text-primary-foreground",
  medium: "bg-accent text-accent-foreground",
  low: "bg-muted text-muted-foreground shadow-[inset_0_0_0_1px_var(--border)]",
};

const LARGE_BAND_CLASSES: Record<ScoreBand, string> = {
  high: "text-primary",
  medium: "text-accent-foreground",
  low: "text-muted-foreground",
};

/** A lead's score in Martian Mono: cobalt from 75, pale cobalt from 50 to 74, grey below 50. */
export const ScoreBadge = ({ score, size = "sm", className }: Props) => {
  const t = useTranslations("common.score");
  const band = score === null ? "low" : getScoreBand(score);
  const label = score === null ? undefined : t("label", { score });

  if (size === "lg") {
    return (
      <div data-slot="score-badge" data-band={band} className={cn("grid justify-items-start gap-1", className)}>
        <span
          aria-label={label}
          className={cn("font-mono text-[52px] leading-none font-medium tracking-[-0.04em]", LARGE_BAND_CLASSES[band])}
        >
          {score ?? "…"}
        </span>
        <span aria-hidden className="text-[13px] text-muted-foreground">
          {t("outOf")}
        </span>
      </div>
    );
  }

  return (
    <span
      data-slot="score-badge"
      data-band={band}
      aria-label={label}
      className={cn(
        "inline-flex h-[22px] min-w-[38px] items-center justify-center rounded-sm px-1.5 font-mono text-xs font-medium tracking-[-0.02em] tabular-nums",
        SMALL_BAND_CLASSES[band],
        className,
      )}
    >
      {score ?? "…"}
    </span>
  );
};
