import { CircleAlertIcon, DownloadIcon, InfoIcon, PlusIcon, SparklesIcon, TriangleAlertIcon } from "lucide-react";
import { useTranslations } from "next-intl";

import { FoundMarker } from "@/components/shared/found-marker";
import { OsmAttribution } from "@/components/shared/osm-attribution";
import { ScoreBadge } from "@/components/shared/score-badge";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Spinner } from "@/components/ui/spinner";

import { SAMPLE_LEAD_STATUSES, SAMPLE_RUN_STATUSES } from "../../constants";
import { LeadStatusBadge, RunStatusBadge } from "./status-badges";

export const ButtonsSample = () => {
  const t = useTranslations("system.buttons");
  return (
    <div className="flex flex-wrap items-center gap-2">
      <Button>
        <PlusIcon data-icon="inline-start" aria-hidden />
        {t("primary")}
      </Button>
      <Button variant="outline">
        <DownloadIcon data-icon="inline-start" aria-hidden />
        {t("outline")}
      </Button>
      <Button variant="secondary">{t("secondary")}</Button>
      <Button variant="ghost">{t("ghost")}</Button>
      <Button variant="destructive">{t("destructive")}</Button>
      <Button variant="destructive-outline">{t("destructiveOutline")}</Button>
      <Button variant="link">{t("link")}</Button>
      <Button disabled>{t("disabled")}</Button>
      <Button disabled>
        <Spinner aria-hidden data-icon="inline-start" />
        {t("loading")}
      </Button>
    </div>
  );
};

export const BadgesSample = () => {
  const t = useTranslations("common.badges");
  return (
    <div className="grid gap-3">
      <div className="flex flex-wrap items-center gap-2">
        {SAMPLE_LEAD_STATUSES.map((status) => (
          <LeadStatusBadge key={status} status={status} />
        ))}
      </div>
      <div className="flex flex-wrap items-center gap-2">
        {SAMPLE_RUN_STATUSES.map((status) => (
          <RunStatusBadge key={status} status={status} />
        ))}
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <Badge variant="ai">
          <SparklesIcon aria-hidden />
          {t("ai")}
        </Badge>
        <Badge variant="later">{t("later")}</Badge>
      </div>
    </div>
  );
};

export const ScoresSample = () => (
  <div className="flex flex-wrap items-end gap-6">
    <div className="flex items-center gap-2">
      {[91, 75, 74, 50, 49].map((score) => (
        <ScoreBadge key={score} score={score} />
      ))}
      <ScoreBadge score={null} />
    </div>
    <ScoreBadge score={91} size="lg" />
    <FoundMarker />
  </div>
);

export const AlertsSample = () => {
  const t = useTranslations("system.alerts");
  return (
    <div className="grid gap-2.5">
      <Alert variant="info">
        <InfoIcon aria-hidden />
        <AlertDescription>{t("infoBody")}</AlertDescription>
      </Alert>
      <Alert variant="warning">
        <TriangleAlertIcon aria-hidden />
        <AlertDescription>{t("warningBody")}</AlertDescription>
      </Alert>
      <Alert variant="destructive">
        <CircleAlertIcon aria-hidden />
        <AlertTitle>{t("destructiveTitle")}</AlertTitle>
        <AlertDescription>{t("destructiveBody")}</AlertDescription>
      </Alert>
    </div>
  );
};

export const OsmSample = () => <OsmAttribution />;
