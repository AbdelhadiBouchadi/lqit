import { BanIcon, CheckIcon, CircleAlertIcon, ClockIcon, LoaderCircleIcon } from "lucide-react";
import { useTranslations } from "next-intl";

import { Badge } from "@/components/ui/badge";
import type { LeadSearchStatus } from "@/modules/lead-searches/constants";

const RUN_BADGE = {
  queued: { variant: "run-queued", icon: ClockIcon, spin: false },
  running: { variant: "run-running", icon: LoaderCircleIcon, spin: true },
  completed: { variant: "run-completed", icon: CheckIcon, spin: false },
  failed: { variant: "run-failed", icon: CircleAlertIcon, spin: false },
  canceled: { variant: "run-canceled", icon: BanIcon, spin: false },
} as const satisfies Record<LeadSearchStatus, unknown>;

export const RunStatusBadge = ({ status, className }: { status: LeadSearchStatus; className?: string }) => {
  const t = useTranslations("searches.status");
  const { variant, icon: Icon, spin } = RUN_BADGE[status];
  return (
    <Badge variant={variant} className={className}>
      <Icon aria-hidden className={spin ? "motion-safe:animate-spin" : undefined} />
      {t(status)}
    </Badge>
  );
};
