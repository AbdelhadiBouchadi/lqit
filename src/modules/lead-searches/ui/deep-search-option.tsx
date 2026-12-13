"use client";

import { AppWindowIcon } from "lucide-react";
import { useTranslations } from "next-intl";

import { Badge } from "@/components/ui/badge";
import { Switch } from "@/components/ui/switch";
import { useIsDemo } from "@/modules/dashboard/hooks/use-is-demo";
import { DEEP_BATCH_MAX } from "@/modules/deep-search/constants";
import { DeepBudgetAlert } from "@/modules/deep-search/ui/deep-budget-alert";

import type { LaunchContext } from "../types";

interface Props {
  budget: LaunchContext["deepBudget"];
  checked: boolean;
  onCheckedChange: (checked: boolean) => void;
  disabled: boolean;
}

// off by default: a deep search spends the scarcest budget, so it is always the user's explicit choice
export const DeepSearchOption = ({ budget, checked, onCheckedChange, disabled }: Props) => {
  const t = useTranslations("deepSearch");
  const count = Math.min(DEEP_BATCH_MAX, budget.remaining);
  const blocked = budget.blockedBy;
  const isDemo = useIsDemo();
  return (
    <div className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-2 rounded-xl border bg-card p-4">
      <Switch
        id="analyse-approfondie"
        checked={checked && !blocked && !isDemo}
        onCheckedChange={onCheckedChange}
        disabled={disabled || !!blocked || isDemo}
        aria-describedby="analyse-approfondie-description"
        className="mt-1"
      />
      <div className="grid gap-2">
        <div className="flex items-start justify-between gap-3">
          <label htmlFor="analyse-approfondie" className="flex cursor-pointer items-start gap-2 font-semibold text-pretty">
            <AppWindowIcon aria-hidden className="mt-0.5 size-4 shrink-0" />
            {t("newSearch.title", { count: blocked ? 0 : count })}
          </label>
          <Badge variant="later">{t("newSearch.optional")}</Badge>
        </div>
        <p id="analyse-approfondie-description" className="text-sm text-pretty text-muted-foreground">
          {t("newSearch.description")}
        </p>
        {blocked ? (
          <DeepBudgetAlert blockedBy={blocked} budget={budget} suffix={t("newSearch.searchStillPossible")} />
        ) : (
          <p className="text-[13px] text-muted-foreground tabular-nums">
            {t("budget.line", {
              left: Math.max(0, budget.userCap - budget.userToday),
              cap: budget.userCap,
              month: budget.month,
              monthCap: budget.monthCap,
              minutes: Math.round(budget.sessionSeconds / 60),
            })}
          </p>
        )}
      </div>
    </div>
  );
};
