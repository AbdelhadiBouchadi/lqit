import { useTranslations } from "next-intl";

import { ScoreBadge } from "@/components/shared/score-badge";
import { cn } from "@/lib/utils";

const FIT_MAX = 40;
const NEED_MAX = 60;

interface Props {
  score: number;
  fit: number;
  need: number;
  className?: string;
}

const Part = ({ value, max, className }: { value: number; max: number; className: string }) => (
  <span className="h-1 overflow-hidden rounded-full bg-muted" style={{ flexGrow: max, flexBasis: 0 }}>
    <span className={cn("block h-full rounded-full", className)} style={{ width: `${Math.min(100, (value / max) * 100)}%` }} />
  </span>
);

// the bar's two parts are sized by their maximum, 40 and 60, so a full fit is a short bar
export const ScoreSplit = ({ score, fit, need, className }: Props) => {
  const t = useTranslations("common.score");
  return (
    <span data-slot="score-split" className={cn("inline-flex items-center gap-2", className)}>
      <ScoreBadge score={score} />
      <span role="img" aria-label={t("split", { fit, need })} className="grid w-[72px] gap-0.5">
        <span aria-hidden className="flex gap-0.5">
          <Part value={fit} max={FIT_MAX} className="bg-primary" />
          <Part value={need} max={NEED_MAX} className="bg-accent-foreground" />
        </span>
        <span aria-hidden className="font-mono text-[11px] leading-none text-muted-foreground tabular-nums">
          {t("splitShort", { fit, need })}
        </span>
      </span>
    </span>
  );
};
