"use client";

import { BanIcon, CircleAlertIcon, ClockIcon, type LucideIcon, UnplugIcon } from "lucide-react";
import Link from "next/link";
import { useTranslations } from "next-intl";

import { Button } from "@/components/ui/button";
import { leadPath } from "@/modules/leads/constants";

interface Props {
  reason: "expired" | "failed" | "canceled" | "disconnected";
  leadId: string;
  companyName: string;
  evidenceCount: number;
  minutes: number;
}

const ICONS: Record<Props["reason"], LucideIcon> = { expired: ClockIcon, failed: CircleAlertIcon, canceled: BanIcon, disconnected: UnplugIcon };

// replaces the browser once its session is over: what was kept, and where to see it
export const SessionEnded = ({ reason, leadId, companyName, evidenceCount, minutes }: Props) => {
  const t = useTranslations("deepSearch.ended");
  const tDone = useTranslations("deepSearch.done");
  const Icon = ICONS[reason];
  const title = {
    expired: t("expiredTitle", { minutes }),
    failed: t("failedTitle", { name: companyName }),
    canceled: t("canceledTitle"),
    disconnected: t("disconnectedTitle"),
  }[reason];
  const body = {
    expired: t("expiredBody", { count: evidenceCount, name: companyName }),
    failed: t("failedBody"),
    canceled: t("canceledBody", { name: companyName }),
    disconnected: t("disconnectedBody", { name: companyName }),
  }[reason];
  return (
    <div className="flex min-h-72 flex-col items-center justify-center gap-3 bg-muted px-6 py-10 text-center">
      <span className="flex size-12 items-center justify-center rounded-xl border bg-background text-primary shadow-xs">
        <Icon aria-hidden className="size-6" />
      </span>
      <h3 className="font-display text-lg font-semibold text-balance">{title}</h3>
      <p className="max-w-[52ch] text-sm text-pretty text-muted-foreground">{body}</p>
      <Button nativeButton={false} render={<Link href={leadPath(leadId)} />} className="mt-1">
        {tDone("viewLead")}
      </Button>
    </div>
  );
};
