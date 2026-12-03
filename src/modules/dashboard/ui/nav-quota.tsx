"use client";

import { useTranslations } from "next-intl";

import { Progress } from "@/components/ui/progress";

interface Props {
  used: number;
  limit: number;
}

/**
 * «Recherches aujourd’hui · 1 sur 3» with a thin cobalt bar. Wired to `dashboard.getSummary` in 05-lead-searches;
 * hidden on the collapsed rail.
 */
export const NavQuota = ({ used, limit }: Props) => {
  const t = useTranslations("dashboard.quota");
  const value = limit > 0 ? Math.min(100, (used / limit) * 100) : 0;
  const usage = t("usage", { used, limit });

  return (
    <div className="grid gap-1.5 rounded-lg border bg-background p-2.5 text-[12.5px] group-data-[collapsible=icon]:hidden">
      <div className="flex items-center justify-between gap-2">
        <span>{t("title")}</span>
        <span className="font-semibold tabular-nums">{usage}</span>
      </div>
      <Progress
        value={value}
        aria-label={t("title")}
        getAriaValueText={() => usage}
        className="[&_[data-slot=progress-track]]:h-1.5 [&_[data-slot=progress-track]]:shadow-[inset_0_0_0_1px_var(--border)]"
      />
    </div>
  );
};
