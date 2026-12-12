"use client";

import { ClockIcon } from "lucide-react";
import { useFormatter, useNow, useTranslations } from "next-intl";

import { Alert, AlertDescription } from "@/components/ui/alert";
import { APP_TIME_ZONE } from "@/constants";

import { DEEP_ERROR_KEYS, type DeepErrorKey } from "../constants";

interface Props {
  blockedBy: DeepErrorKey;
  budget: { userCap: number; globalCap: number; month: number; monthCap: number };
  // the new-search form adds that the search itself is still possible
  suffix?: string;
}

const KEYS = {
  [DEEP_ERROR_KEYS.userCap]: "userCap",
  [DEEP_ERROR_KEYS.monthCap]: "monthCap",
  [DEEP_ERROR_KEYS.globalCap]: "globalCap",
  [DEEP_ERROR_KEYS.monthBudget]: "monthBudget",
} as const;

// the amber alert under a disabled launch: which budget ran out, and when it comes back
export const DeepBudgetAlert = ({ blockedBy, budget, suffix }: Props) => {
  const t = useTranslations("leads.deep.blocked");
  const format = useFormatter();
  const now = useNow();
  const key = KEYS[blockedBy as keyof typeof KEYS];
  if (!key) return null;
  const nextMonth = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + 1, 15));
  const month = format.dateTime(nextMonth, { month: "long", timeZone: APP_TIME_ZONE });
  const cap = key === "globalCap" ? budget.globalCap : key === "monthCap" ? budget.monthCap : budget.userCap;
  return (
    <Alert variant="warning">
      <ClockIcon aria-hidden />
      <AlertDescription>
        {t.rich(key, { cap, used: budget.month, month, b: (chunks) => <strong className="font-semibold">{chunks}</strong>, sup: (chunks) => <sup>{chunks}</sup> })}
        {suffix ? ` ${suffix}` : null}
      </AlertDescription>
    </Alert>
  );
};
