"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useSuspenseQuery } from "@tanstack/react-query";
import { CheckIcon, CircleAlertIcon, LockIcon, SearchIcon, TargetIcon } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useFormatter, useTranslations } from "next-intl";
import { useState } from "react";
import { Controller, useForm, useWatch } from "react-hook-form";
import { toast } from "sonner";

import { EmptyState } from "@/components/shared/empty-state";
import { ErrorState } from "@/components/shared/error-state";
import { LoadingState } from "@/components/shared/loading-state";
import { OvertureAttribution } from "@/components/shared/overture-attribution";
import { QueryBoundary } from "@/components/shared/query-boundary";
import { Stat } from "@/components/shared/stat";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { FieldLegend, FieldSet } from "@/components/ui/field";
import { Progress } from "@/components/ui/progress";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { Spinner } from "@/components/ui/spinner";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { useErrorMessage } from "@/hooks/use-error-message";
import { cn } from "@/lib/utils";
import { DEEP_BATCH_MAX } from "@/modules/deep-search/constants";
import { NEW_ICP_PATH } from "@/modules/icps/constants";
import { useIcpLabels } from "@/modules/icps/hooks/use-icp-labels";
import { CreateAccountButton } from "@/modules/auth/ui/create-account-button";
import { useIsDemo, useIsKnownNotDemo } from "@/modules/dashboard/hooks/use-is-demo";
import { useTRPC } from "@/trpc/client";

import { DEFAULT_TARGET_COUNT, searchPath, TARGET_COUNTS, type TargetCount } from "../../constants";
import { useCreateLeadSearch } from "../../hooks/use-lead-search-mutations";
import { releaseDate } from "../../lib/release-date";
import { estimateSearch } from "../../lib/estimate-search";
import { rememberLiveToken } from "../../lib/live-token";
import { type LeadSearchCreateInput, leadSearchCreateSchema } from "../../schemas";
import type { LaunchContext } from "../../types";
import { DeepSearchOption } from "../deep-search-option";

const SOURCES = [
  { title: "sourceOverture", hint: "sourceOvertureHint" },
  { title: "sourceSites", hint: "sourceSitesHint" },
  { title: "sourceOsm", hint: "sourceOsmHint" },
] as const;

const RecapRow = ({ label, value }: { label: string; value: string }) => (
  <div className="flex items-baseline justify-between gap-4 text-sm">
    <dt className="text-muted-foreground">{label}</dt>
    <dd className="text-right">{value}</dd>
  </div>
);

const Recap = ({ context, icpId, targetCount, deepCount, isPending }: {
  context: LaunchContext;
  icpId: string;
  targetCount: TargetCount;
  // analyses that will follow the search, 0 when the option is off
  deepCount: number;
  isPending: boolean;
}) => {
  const t = useTranslations("searches.new");
  const tDeep = useTranslations("deepSearch.newSearch");
  const tRoot = useTranslations();
  const format = useFormatter();
  const isDemo = useIsDemo();
  const knownNotDemo = useIsKnownNotDemo();
  const icp =context.icps.find((item) => item.id === icpId);
  const estimate = estimateSearch({ targetCount, placesCount: icp?.placesAvailable ?? null });
  const { used, cap } = context.usageToday;
  const userCapReached = used >= cap;
  const blocked = !knownNotDemo || userCapReached || context.globalCapReached || !icp;
  const usage = t("usageValue", { used, cap });

  return (
    <aside aria-labelledby="recapitulatif" className="rounded-xl border bg-card lg:sticky lg:top-6">
      <h2 id="recapitulatif" className="border-b px-5 py-4 text-sm font-semibold">
        {t("recap")}
      </h2>
      <div className="grid gap-4 px-5 py-4">
        <dl className="grid gap-2.5">
          <RecapRow label={t("recapIcp")} value={icp?.name ?? "-"} />
          <RecapRow label={t("recapSources")} value={t("recapSourcesValue")} />
          <RecapRow label={t("recapTarget")} value={t("recapTargetValue", { count: targetCount })} />
          <RecapRow label={t("recapDuration")} value={t("recapDurationValue", { minutes: estimate.minutes })} />
          {deepCount > 0 ? (
            <RecapRow
              label={tDeep("recapLabel")}
              value={`${tDeep("recap", { count: deepCount })}, ${tDeep("recapDuration", { minutes: Math.round((deepCount * context.deepBudget.sessionSeconds) / 60) })}`}
            />
          ) : null}
        </dl>
        <div className="grid grid-cols-2 gap-4 border-t pt-4">
          <Stat
            value={estimate.placesCount === null ? "-" : t("placesValue", { count: format.number(estimate.placesCount) })}
            label={t("placesLabel")}
          />
          <Stat value={t("aiRequestsValue", { count: estimate.aiRequests })} label={t("aiRequestsLabel")} />
        </div>
        <RecapRow label={t("cost")} value={t("costValue")} />
        <div className="grid gap-1.5">
          <div className="flex items-center justify-between text-sm">
            <span>{t("usage")}</span>
            <span className="font-semibold tabular-nums">{usage}</span>
          </div>
          <Progress value={cap > 0 ? Math.min(100, (used / cap) * 100) : 0} aria-label={t("usage")} getAriaValueText={() => usage} />
        </div>
        {isDemo ? (
          <Alert variant="info">
            <LockIcon aria-hidden />
            <AlertDescription>
              {tRoot.rich("demo.launchDisabled", { b: (chunks) => <strong className="font-semibold text-foreground">{chunks}</strong> })}
            </AlertDescription>
          </Alert>
        ) : userCapReached ? (
          <Alert variant="warning">
            <CircleAlertIcon aria-hidden />
            <AlertDescription>{tRoot("errors.searches.userCapReached")}</AlertDescription>
          </Alert>
        ) : context.globalCapReached ? (
          <Alert variant="warning">
            <CircleAlertIcon aria-hidden />
            <AlertDescription>{tRoot("errors.searches.globalCapReached")}</AlertDescription>
          </Alert>
        ) : null}
        <Button type="submit" form="nouvelle-recherche" size="lg" className="w-full" disabled={blocked || isPending}>
          {isPending ? <Spinner aria-hidden /> : <SearchIcon data-icon="inline-start" aria-hidden />}
          {isPending ? t("launching") : t("launch")}
        </Button>
        {isDemo ? (
          <CreateAccountButton size="lg" className="w-full" />
        ) : (
          <p className="text-center text-[13px] text-muted-foreground">{deepCount > 0 ? tDeep("hint") : t("launchHint")}</p>
        )}
      </div>
    </aside>
  );
};

const NewSearchView = ({ initialIcpId }: { initialIcpId: string | null }) => {
  const t = useTranslations("searches.new");
  const format = useFormatter();
  const labels = useIcpLabels();
  const toMessage = useErrorMessage();
  const router = useRouter();
  const trpc = useTRPC();
  const { data: context } = useSuspenseQuery(trpc.leadSearches.getLaunchContext.queryOptions());
  const create = useCreateLeadSearch();
  const [isLeaving, setIsLeaving] = useState(false);

  const firstIcp = context.icps.find((icp) => icp.id === initialIcpId) ?? context.icps[0];
  const form = useForm<LeadSearchCreateInput>({
    resolver: zodResolver(leadSearchCreateSchema),
    defaultValues: { icpId: firstIcp?.id ?? "", targetCount: DEFAULT_TARGET_COUNT, deepSearchBest: false },
  });
  const [icpId, targetCount, deepSearchBest] = useWatch({ control: form.control, name: ["icpId", "targetCount", "deepSearchBest"] });
  const deepCount = deepSearchBest && !context.deepBudget.blockedBy ? Math.min(DEEP_BATCH_MAX, context.deepBudget.remaining) : 0;

  if (context.icps.length === 0) {
    return (
      <EmptyState
        icon={TargetIcon}
        title={t("noIcpTitle")}
        description={t("noIcpDescription")}
        action={
          <Button nativeButton={false} render={<Link href={NEW_ICP_PATH} />}>
            {t("noIcpAction")}
          </Button>
        }
      />
    );
  }

  // a blocked budget shows the switch off: the form sends what it shows, never a stale «on»
  const submit = (values: LeadSearchCreateInput) => {
    create.mutate({ ...values, deepSearchBest: values.deepSearchBest && !context.deepBudget.blockedBy }, {
      onSuccess: (result) => {
        setIsLeaving(true);
        rememberLiveToken(result.searchId, { runId: result.runId, publicAccessToken: result.publicAccessToken });
        toast.success(t("launched"));
        router.push(searchPath(result.searchId));
      },
      onError: (error) => toast.error(toMessage(error)),
    });
  };

  const isPending = create.isPending || isLeaving;

  return (
    <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_360px]">
      <form id="nouvelle-recherche" onSubmit={form.handleSubmit(submit)} noValidate className="grid gap-7">
        <Controller
          control={form.control}
          name="icpId"
          render={({ field }) => (
            <FieldSet className="gap-2.5">
              <FieldLegend variant="label">{t("icp")}</FieldLegend>
              <RadioGroup value={field.value} onValueChange={(next) => field.onChange(String(next))} disabled={isPending} className="gap-2.5">
                {context.icps.map((icp) => {
                  const id = `icp-${icp.id}`;
                  return (
                    <label
                      key={icp.id}
                      htmlFor={id}
                      className={cn(
                        "flex cursor-pointer items-start gap-3 rounded-xl border bg-card p-4 transition-colors",
                        "has-data-checked:border-2 has-data-checked:border-primary has-data-checked:bg-primary/5 has-data-checked:p-[15px]",
                        "has-focus-visible:ring-2 has-focus-visible:ring-ring/50",
                      )}
                    >
                      <RadioGroupItem id={id} value={icp.id} className="mt-0.5" />
                      <span className="grid min-w-0 flex-1 gap-0.5">
                        <span className="flex items-baseline justify-between gap-3">
                          <span className="font-semibold">{icp.name}</span>
                          <span className="shrink-0 text-sm text-muted-foreground tabular-nums">{t("icpLeads", { count: icp.leadCount })}</span>
                        </span>
                        <span className="text-sm text-muted-foreground">
                          {format.list(icp.sectors.map(labels.sector), "and")}, {labels.zone(icp.cities, icp.radiusKm)}
                        </span>
                      </span>
                    </label>
                  );
                })}
              </RadioGroup>
            </FieldSet>
          )}
        />

        <FieldSet className="gap-2.5">
          <FieldLegend variant="label">{t("sources")}</FieldLegend>
          {/* informative: every search uses all three, so nothing here can be unticked */}
          <ul className="grid gap-2.5 sm:grid-cols-2" aria-describedby="sources-hint">
            {SOURCES.map((source) => (
              <li key={source.title} className="flex items-start gap-3 rounded-xl border border-primary/50 bg-primary/5 p-4">
                <span className="mt-0.5 flex size-4 shrink-0 items-center justify-center rounded-[4px] bg-primary text-primary-foreground">
                  <CheckIcon aria-hidden className="size-3" />
                </span>
                <span className="grid gap-0.5">
                  <span className="font-semibold">{t(source.title)}</span>
                  <span className="text-sm text-pretty text-muted-foreground">{t(source.hint)}</span>
                </span>
              </li>
            ))}
          </ul>
          <p id="sources-hint" className="text-[13px] text-muted-foreground">
            {t("sourcesHint")}
          </p>
        </FieldSet>

        <Controller
          control={form.control}
          name="targetCount"
          render={({ field }) => (
            <FieldSet className="gap-2.5">
              <FieldLegend variant="label" id="objectif">
                {t("target")}
              </FieldLegend>
              <ToggleGroup
                aria-labelledby="objectif"
                variant="outline"
                value={[String(field.value)]}
                onValueChange={(next) => {
                  const value = Number(next[next.length - 1]);
                  if (TARGET_COUNTS.includes(value as TargetCount)) field.onChange(value);
                }}
                disabled={isPending}
              >
                {TARGET_COUNTS.map((count) => (
                  <ToggleGroupItem key={count} value={String(count)} aria-label={t("targetOption", { count })} className="min-w-14 tabular-nums aria-pressed:bg-primary aria-pressed:text-primary-foreground aria-pressed:hover:bg-primary/90">
                    {count}
                  </ToggleGroupItem>
                ))}
              </ToggleGroup>
            </FieldSet>
          )}
        />

        <Controller
          control={form.control}
          name="deepSearchBest"
          render={({ field }) => (
            <DeepSearchOption budget={context.deepBudget} checked={!!field.value} onCheckedChange={field.onChange} disabled={isPending} />
          )}
        />

        {context.placesRelease ? (
          <div className="grid gap-1 text-xs text-muted-foreground">
            <span>
              {t("release", {
                date: format.dateTime(releaseDate(context.placesRelease.release, context.placesRelease.importedAt) ?? context.placesRelease.importedAt, {
                  day: "numeric",
                  month: "long",
                  year: "numeric",
                  timeZone: "UTC",
                }),
              })}
            </span>
            <OvertureAttribution />
          </div>
        ) : null}
      </form>

      <Recap context={context} icpId={icpId} targetCount={targetCount as TargetCount} deepCount={deepCount} isPending={isPending} />
    </div>
  );
};

export default NewSearchView;

export const NewSearchViewLoading = () => <LoadingState variant="panel" className="min-h-96" />;

export const NewSearchViewError = ({ onRetry }: { onRetry: () => void }) => {
  const t = useTranslations("searches.new");
  return <ErrorState title={t("errorTitle")} onRetry={onRetry} />;
};

export const NewSearchSection = ({ initialIcpId }: { initialIcpId: string | null }) => (
  <QueryBoundary loading={<NewSearchViewLoading />} error={(retry) => <NewSearchViewError onRetry={retry} />}>
    <NewSearchView initialIcpId={initialIcpId} />
  </QueryBoundary>
);
