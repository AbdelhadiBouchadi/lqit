"use client";

import { useTranslations } from "next-intl";

import { Progress } from "@/components/ui/progress";
import { cn } from "@/lib/utils";

interface Props {
  searches: { used: number; cap: number };
  deep: { today: number; cap: number; month: number; monthCap: number };
  // the demo spends nothing, so a count would only say 0 forever
  isDemo?: boolean;
}

const Counter = ({ title, used, limit, label }: { title: string; used: number; limit: number; label?: string }) => {
  const t = useTranslations("dashboard.quota");
  const full = !label && limit > 0 && used >= limit;
  const usage = label ?? t("usage", { used, limit });
  return (
    <div className="grid gap-1.5">
      <div className="flex items-center justify-between gap-2">
        <span>{title}</span>
        <span className={cn("font-semibold tabular-nums", full && "text-warning")}>{usage}</span>
      </div>
      <Progress
        value={limit > 0 ? Math.min(100, (used / limit) * 100) : 0}
        aria-label={title}
        getAriaValueText={() => usage}
        className={cn(
          "[&_[data-slot=progress-track]]:h-1.5 [&_[data-slot=progress-track]]:shadow-[inset_0_0_0_1px_var(--border)]",
          full && "[&_[data-slot=progress-indicator]]:bg-warning",
        )}
      />
    </div>
  );
};

// what counts toward today's caps; amber once a counter is full; hidden on the collapsed rail
export const NavQuota = ({ searches, deep, isDemo = false }: Props) => {
  const t = useTranslations("dashboard.quota");
  const tDemo = useTranslations("demo");
  if (isDemo) {
    return (
      <div className="grid gap-2.5 rounded-lg border bg-background p-2.5 text-[12.5px] group-data-[collapsible=icon]:hidden">
        <Counter title={t("title")} used={0} limit={0} label={tDemo("quota")} />
        <Counter title={t("deepTitle")} used={0} limit={0} label={tDemo("quota")} />
      </div>
    );
  }
  return (
    <div className="grid gap-2.5 rounded-lg border bg-background p-2.5 text-[12.5px] group-data-[collapsible=icon]:hidden">
      <Counter title={t("title")} used={searches.used} limit={searches.cap} />
      <div className="grid gap-1">
        <Counter title={t("deepTitle")} used={deep.today} limit={deep.cap} />
        <p className="text-muted-foreground tabular-nums">{t("deepMonth", { used: deep.month, limit: deep.monthCap })}</p>
      </div>
    </div>
  );
};
