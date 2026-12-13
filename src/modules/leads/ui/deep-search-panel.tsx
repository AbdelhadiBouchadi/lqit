"use client";

import { useSuspenseQuery } from "@tanstack/react-query";
import { ActivityIcon, AppWindowIcon, ChevronRightIcon } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { useState } from "react";
import { toast } from "sonner";

import { DemoLock } from "@/components/shared/demo-lock";
import { RelativeTime } from "@/components/shared/relative-time";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { useErrorMessage } from "@/hooks/use-error-message";
import { useIsDemo } from "@/modules/dashboard/hooks/use-is-demo";
import { ACTIVE_DEEP_STATUSES, analysisPath } from "@/modules/deep-search/constants";
import { useStartDeepSearch } from "@/modules/deep-search/hooks/use-deep-search-mutations";
import { DeepBudgetAlert } from "@/modules/deep-search/ui/deep-budget-alert";
import { useTRPC } from "@/trpc/client";

import type { LeadGetOne } from "../types";

const Line = ({ label, value }: { label: string; value: string | number }) => (
  <div className="flex justify-between gap-3 text-sm">
    <dt className="text-muted-foreground">{label}</dt>
    <dd className="tabular-nums">{value}</dd>
  </div>
);

// the lead's last analysis, or the way to start one; a lead whose search was deleted can't be analysed
export const DeepSearchPanel = ({ lead }: { lead: LeadGetOne }) => {
  const t = useTranslations("leads.deep");
  const trpc = useTRPC();
  const router = useRouter();
  const toMessage = useErrorMessage();
  const { data: budget } = useSuspenseQuery(trpc.deepSearch.getBudget.queryOptions());
  const start = useStartDeepSearch();
  const isDemo = useIsDemo();
  const [isLeaving, setIsLeaving] = useState(false);
  const last = lead.lastAnalysis;
  if (!lead.search) return null;

  const active = last && ACTIVE_DEEP_STATUSES.includes(last.status);
  const finished = last && (last.status === "done" || last.status === "expired") && last.pagesVisited > 0;
  const onLaunch = () =>
    start.mutate(
      { leadIds: [lead.id] },
      {
        onSuccess: (result) => {
          setIsLeaving(true);
          router.push(analysisPath(result.searchId, result.batchId));
        },
        onError: (error) => toast.error(toMessage(error)),
      },
    );

  return (
    <Card size="sm">
      <CardHeader className="flex flex-row items-baseline justify-between gap-3">
        <CardTitle className="text-sm">{t("title")}</CardTitle>
        {finished && last.endedAt ? <RelativeTime date={last.endedAt} variant="calendar" className="text-[13px] text-muted-foreground" /> : null}
      </CardHeader>
      <CardContent className="grid gap-3">
        {active ? (
          <>
            <p className="text-sm text-pretty text-muted-foreground">{t("running")}</p>
            <Button variant="outline" nativeButton={false} render={<Link href={analysisPath(last.searchId, last.batchId)} />}>
              {t("follow")}
              <ChevronRightIcon data-icon="inline-end" aria-hidden />
            </Button>
          </>
        ) : finished ? (
          <>
            <dl className="grid gap-2">
              <Line label={t("duration")} value={t("durationValue", { minutes: Math.floor(last.browserSeconds / 60), seconds: last.browserSeconds % 60 })} />
              <Line label={t("pages")} value={last.pagesVisited} />
              <Line label={t("evidence")} value={last.evidenceAdded} />
            </dl>
            <Button variant="outline" nativeButton={false} render={<Link href={analysisPath(last.searchId, last.batchId)} />}>
              <ActivityIcon data-icon="inline-start" aria-hidden />
              {t("replay")}
            </Button>
          </>
        ) : (
          <>
            {last && (last.status === "failed" || last.status === "canceled" || last.status === "expired") ? (
              <p className="text-sm text-pretty text-muted-foreground">{t(`ended.${last.status}`)}</p>
            ) : (
              <p className="text-sm text-pretty text-muted-foreground">{t("description")}</p>
            )}
            <DemoLock locked={isDemo} className="w-full">
              <Button
                variant="outline"
                className={isDemo ? "w-full" : undefined}
                onClick={onLaunch}
                disabled={isDemo || !!budget.blockedBy || start.isPending || isLeaving}
              >
                <AppWindowIcon data-icon="inline-start" aria-hidden />
                {start.isPending || isLeaving ? t("launching") : t("launch")}
              </Button>
            </DemoLock>
            {isDemo ? null : budget.blockedBy ? (
              <DeepBudgetAlert blockedBy={budget.blockedBy} budget={budget} />
            ) : (
              <p className="text-[13px] text-muted-foreground">{t("remaining", { count: budget.remaining })}</p>
            )}
          </>
        )}
      </CardContent>
    </Card>
  );
};
