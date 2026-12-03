import { BanIcon, CheckIcon, CircleAlertIcon, ClockIcon, LoaderCircleIcon } from "lucide-react";
import { useTranslations } from "next-intl";

import { FoundMarker } from "@/components/shared/found-marker";
import { Badge } from "@/components/ui/badge";

import type { SampleLeadStatus, SampleRunStatus } from "../../constants";

const LEAD_VARIANT = {
  new: "status-new",
  qualified: "status-qualified",
  contacted: "status-contacted",
  won: "status-won",
  lost: "status-lost",
  discarded: "status-discarded",
} as const satisfies Record<SampleLeadStatus, string>;

/** How 06-leads will render a status: the variant, and the citron square on «Nouveau» only. */
export const LeadStatusBadge = ({ status }: { status: SampleLeadStatus }) => {
  const t = useTranslations("system.leadStatus");
  return (
    <Badge variant={LEAD_VARIANT[status]}>
      {status === "new" ? <FoundMarker decorative className="size-[7px]" /> : null}
      {t(status)}
    </Badge>
  );
};

const RUN_BADGE = {
  queued: { variant: "run-queued", icon: ClockIcon, spin: false },
  running: { variant: "run-running", icon: LoaderCircleIcon, spin: true },
  completed: { variant: "run-completed", icon: CheckIcon, spin: false },
  failed: { variant: "run-failed", icon: CircleAlertIcon, spin: false },
  canceled: { variant: "run-canceled", icon: BanIcon, spin: false },
} as const satisfies Record<SampleRunStatus, unknown>;

/** How 05-lead-searches will render a run status: variant plus its icon (a spinner while running). */
export const RunStatusBadge = ({ status }: { status: SampleRunStatus }) => {
  const t = useTranslations("system.runStatus");
  const { variant, icon: Icon, spin } = RUN_BADGE[status];
  return (
    <Badge variant={variant}>
      <Icon aria-hidden className={spin ? "motion-safe:animate-spin" : undefined} />
      {t(status)}
    </Badge>
  );
};
