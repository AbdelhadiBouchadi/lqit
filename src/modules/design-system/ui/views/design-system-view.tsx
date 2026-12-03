import { getTranslations } from "next-intl/server";
import type { ReactNode } from "react";

import { PageHeader } from "@/components/shared/page-header";
import { Badge } from "@/components/ui/badge";

import { FeedbackSample } from "../samples/feedback-sample";
import { FormsSample } from "../samples/forms-sample";
import { FiguresSample, ShellFooterSample, StatesSample } from "../samples/state-samples";
import { AlertsSample, BadgesSample, ButtonsSample, OsmSample, ScoresSample } from "../samples/static-samples";
import { TableSample } from "../samples/table-sample";
import { ThemePair } from "../theme-pair";

interface Props {
  /** The hydration proof (HealthCheckSection: its own Suspense and ErrorBoundary), injected by the page. */
  health: ReactNode;
}

/**
 * /systeme: every shared piece and variant, each section in light and in dark. A review surface for the human
 * and a regression page for screenshots, not a product screen. Order follows the prompt (§4 then §5).
 */
const DesignSystemView = async ({ health }: Props) => {
  const t = await getTranslations("system");

  return (
    <div className="grid gap-8 pb-16">
      <PageHeader
        title={t("title")}
        description={t("description")}
        badge={<Badge variant="later">{t("devOnly")}</Badge>}
      />

      <section className="grid gap-3" aria-labelledby="systeme-health">
        <h2 id="systeme-health" className="font-display text-lg font-semibold tracking-[-0.01em]">
          {t("sections.health")}
        </h2>
        <div className="rounded-xl border bg-background p-4">{health}</div>
      </section>

      <ThemePair title={t("sections.buttons")}>
        <ButtonsSample />
      </ThemePair>
      <ThemePair title={t("sections.badges")}>
        <BadgesSample />
      </ThemePair>
      <ThemePair title={t("sections.scores")}>
        <ScoresSample />
      </ThemePair>
      <ThemePair title={t("sections.alerts")}>
        <AlertsSample />
      </ThemePair>
      <ThemePair title={t("sections.forms")}>
        <FormsSample />
      </ThemePair>
      <ThemePair title={t("sections.table")} stacked>
        <TableSample />
      </ThemePair>
      <ThemePair title={t("sections.states")}>
        <StatesSample />
      </ThemePair>
      <ThemePair title={t("sections.feedback")}>
        <FeedbackSample />
      </ThemePair>
      <ThemePair title={t("sections.figures")}>
        <FiguresSample />
      </ThemePair>
      <ThemePair title={t("sections.shell")}>
        <ShellFooterSample />
      </ThemePair>
      <ThemePair title={t("sections.osm")}>
        <OsmSample />
      </ThemePair>
    </div>
  );
};

export default DesignSystemView;
