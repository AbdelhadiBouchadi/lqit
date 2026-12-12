"use client";

import type { Route } from "next";
import Link from "next/link";
import { useTranslations } from "next-intl";

import { FoundMarker } from "@/components/shared/found-marker";
import { AnalysedIcon } from "./analysed-icon";
import { RelativeTime } from "@/components/shared/relative-time";
import { ScoreBadge } from "@/components/shared/score-badge";
import { SignalBadge } from "@/components/shared/signal-badge";

import { usePlaceText } from "../hooks/use-lead-labels";
import type { LeadListItem } from "../types";
import { StatusSelect } from "./status-select";

const MAX_BADGES = 2;

// below 768px the table becomes a list of cards; the status stays changeable in place
export const LeadCards = ({ leads, hrefFor }: { leads: readonly LeadListItem[]; hrefFor: (lead: LeadListItem) => Route }) => {
  const t = useTranslations("leads.list");
  const placeText = usePlaceText();

  return (
    <ul className="grid divide-y md:hidden">
      {leads.map((lead) => {
        const place = placeText(lead);
        return (
          <li key={lead.id} className="relative grid gap-2 py-3">
            <div className="flex items-start justify-between gap-3">
              <div className="grid min-w-0 gap-0.5">
                <Link
                  href={hrefFor(lead)}
                  className="flex items-center gap-1.5 font-semibold outline-none after:absolute after:inset-0 focus-visible:underline"
                >
                  <span className="truncate">{lead.companyName}</span>
                  {lead.status === "new" ? <FoundMarker /> : null}
                  {lead.analysedAt ? <AnalysedIcon /> : null}
                </Link>
                <span className="truncate text-[13px] text-muted-foreground">
                  {lead.domain ?? <span className="italic">{t("noSite")}</span>}
                  {place ? t("placeAfter", { place }) : null}
                </span>
              </div>
              <ScoreBadge score={lead.score} />
            </div>
            <div className="flex items-center justify-between gap-2">
              <span className="flex min-w-0 flex-wrap items-center gap-1.5">
                {lead.signals.slice(0, MAX_BADGES).map((signal) => (
                  <SignalBadge key={signal.id} signal={signal.kind} />
                ))}
                {lead.signals.length > MAX_BADGES ? (
                  <span className="font-mono text-xs text-muted-foreground">{t("moreSignals", { count: lead.signals.length - MAX_BADGES })}</span>
                ) : null}
              </span>
              <span className="relative z-10 flex shrink-0 items-center gap-2">
                <RelativeTime date={lead.createdAt} className="text-xs whitespace-nowrap text-muted-foreground" />
                <StatusSelect leadId={lead.id} companyName={lead.companyName} status={lead.status} />
              </span>
            </div>
          </li>
        );
      })}
    </ul>
  );
};
