"use client";

import { useFormatter, useNow, useTranslations } from "next-intl";

import { cn } from "@/lib/utils";

const DAY_MS = 24 * 60 * 60 * 1000;
const MINUTE_MS = 60 * 1000;

interface Props {
  date: Date;
  /**
   * relative: «il y a 2 h» within 24 hours, then «28 nov.» (leads list).
   * calendar: «Aujourd’hui, 17:42» today, then «21 nov., 10:05» (searches list).
   */
  variant?: "relative" | "calendar";
  className?: string;
}

/**
 * A date as the lists show it, always through next-intl's formatter and the named formats, in Africa/Casablanca.
 * `now` starts from the request's `now` (src/i18n/request.ts), so server and client agree, then ticks every minute.
 */
export const RelativeTime = ({ date, variant = "relative", className }: Props) => {
  const format = useFormatter();
  const t = useTranslations("common.time");
  const now = useNow({ updateInterval: MINUTE_MS });

  // Calendar days in the app's time zone, compared as formatted strings («03/12/2026»).
  const dayOf = (value: Date) => format.dateTime(value, { year: "numeric", month: "2-digit", day: "2-digit" });
  const sameYear = format.dateTime(date, { year: "numeric" }) === format.dateTime(now, { year: "numeric" });
  const elapsed = now.getTime() - date.getTime();

  let text: string;
  if (variant === "calendar") {
    text =
      dayOf(date) === dayOf(now)
        ? t("todayAt", { time: format.dateTime(date, "time") })
        : format.dateTime(date, sameYear ? "withTime" : "short");
  } else {
    text =
      elapsed >= 0 && elapsed < DAY_MS
        ? format.relativeTime(date, { now, style: "short" })
        : format.dateTime(date, sameYear ? "dayMonth" : "short");
  }

  return (
    <time
      dateTime={date.toISOString()}
      title={format.dateTime(date, { dateStyle: "full", timeStyle: "short" })}
      className={cn("tabular-nums", className)}
    >
      {text}
    </time>
  );
};
