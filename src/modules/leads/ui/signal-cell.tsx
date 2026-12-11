"use client";

import { useTranslations } from "next-intl";

import { SignalBadge } from "@/components/shared/signal-badge";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import type { NeedSignalKey } from "@/modules/icps/constants";

import { useSignalSummary } from "../hooks/use-lead-labels";
import type { SignalParams } from "../schemas";

interface CellSignal {
  id: string;
  kind: NeedSignalKey;
  summaryKey: string;
  summaryParams: SignalParams;
}

const MAX_BADGES = 2;

// the list arrives sorted by points, so the two badges shown are the ones that weigh most
export const SignalCell = ({ signals }: { signals: readonly CellSignal[] }) => {
  const t = useTranslations("leads.list");
  const summary = useSignalSummary();
  const hidden = signals.slice(MAX_BADGES);

  return (
    <span className="flex flex-wrap items-center gap-1.5">
      {signals.slice(0, MAX_BADGES).map((signal) => {
        const text = summary(signal);
        return text ? (
          <Tooltip key={signal.id}>
            <TooltipTrigger render={<span className="rounded-sm outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50" tabIndex={0} />}>
              <SignalBadge signal={signal.kind} />
            </TooltipTrigger>
            <TooltipContent>{text}</TooltipContent>
          </Tooltip>
        ) : (
          <SignalBadge key={signal.id} signal={signal.kind} />
        );
      })}
      {hidden.length > 0 ? (
        <Tooltip>
          <TooltipTrigger
            aria-label={t("moreSignalsLabel", { count: hidden.length })}
            render={
              <span
                tabIndex={0}
                className="inline-flex h-[22px] items-center rounded-sm border px-1.5 font-mono text-xs text-muted-foreground outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50"
              />
            }
          >
            {t("moreSignals", { count: hidden.length })}
          </TooltipTrigger>
          <TooltipContent>
            <ul className="grid gap-0.5">
              {hidden.map((signal) => (
                <li key={signal.id}>{summary(signal) ?? <SignalBadge signal={signal.kind} />}</li>
              ))}
            </ul>
          </TooltipContent>
        </Tooltip>
      ) : null}
    </span>
  );
};
