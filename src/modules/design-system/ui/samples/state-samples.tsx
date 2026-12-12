"use client";

import { SearchIcon, SearchXIcon } from "lucide-react";
import { useNow, useTranslations } from "next-intl";

import { EmptyState } from "@/components/shared/empty-state";
import { ErrorState } from "@/components/shared/error-state";
import { LoadingState } from "@/components/shared/loading-state";
import { RelativeTime } from "@/components/shared/relative-time";
import { Stat } from "@/components/shared/stat";
import { Button } from "@/components/ui/button";
import { NavQuota } from "@/modules/dashboard/ui/nav-quota";
import { NavUser } from "@/modules/dashboard/ui/nav-user";

import { SAMPLE_QUOTA, SAMPLE_USER } from "../../constants";

/** Client because the error state's retry and the relative dates are interactive; samples stay inert. */
export const StatesSample = () => {
  const t = useTranslations("system.states");
  return (
    <div className="grid gap-4">
      <EmptyState
        icon={SearchIcon}
        title={t("emptyTitle")}
        description={t("emptyDescription")}
        className="rounded-lg border border-dashed"
      />
      <EmptyState
        icon={SearchXIcon}
        title={t("noResultsTitle")}
        description={t("noResultsDescription")}
        action={<Button variant="outline">{t("resetFilters")}</Button>}
        className="rounded-lg border border-dashed"
      />
      <LoadingState variant="table" rows={3} />
      <LoadingState variant="panel" className="min-h-20 rounded-lg border" />
      <ErrorState
        title={t("errorTitle")}
        description={t("errorDescription")}
        onRetry={() => undefined}
        className="rounded-lg border"
      />
    </div>
  );
};

/** Fixed offsets from "now" so the three date formats always show: relative, «Aujourd’hui, HH:MM», an older day. */
const MINUTE = 60_000;

export const FiguresSample = () => {
  const t = useTranslations("system.figures");
  // The request's `now` (src/i18n/request.ts): identical on the server and at hydration.
  const now = useNow().getTime();
  return (
    <div className="grid gap-4">
      <div className="flex flex-wrap gap-x-8 gap-y-3">
        <Stat value={3} label={t("aiRequests")} />
        <Stat value={18_420} label={t("tokens")} />
        <Stat value={14} label={t("pages")} />
        <Stat value={1} label={t("osmRequests")} />
      </div>
      <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1.5 text-[13.5px]">
        <dt className="text-muted-foreground">{t("relative")}</dt>
        <dd>
          <RelativeTime date={new Date(now - 120 * MINUTE)} />
        </dd>
        <dt className="text-muted-foreground">{t("calendar")}</dt>
        <dd>
          <RelativeTime date={new Date(now - 5 * MINUTE)} variant="calendar" />
        </dd>
        <dt className="text-muted-foreground">{t("older")}</dt>
        <dd>
          <RelativeTime date={new Date(now - 9 * 24 * 60 * MINUTE)} />
        </dd>
      </dl>
    </div>
  );
};

/** The sidebar footer pieces, outside the sidebar so both themes show; NavUser needs the shell's SidebarProvider. */
export const ShellFooterSample = () => (
  <div className="grid max-w-64 gap-2">
    <NavQuota searches={SAMPLE_QUOTA.searches} deep={SAMPLE_QUOTA.deep} />
    <NavUser user={SAMPLE_USER} />
  </div>
);
