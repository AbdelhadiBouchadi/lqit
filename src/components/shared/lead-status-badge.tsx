import { useTranslations } from "next-intl";

import { FoundMarker } from "@/components/shared/found-marker";
import { Badge } from "@/components/ui/badge";
import { LEAD_STATUS_LABEL_KEYS, type LeadStatus } from "@/modules/leads/constants";

const LEAD_VARIANT = {
  new: "status-new",
  qualified: "status-qualified",
  contacted: "status-contacted",
  won: "status-won",
  lost: "status-lost",
  discarded: "status-discarded",
} as const satisfies Record<LeadStatus, string>;

// the citron square goes on «Nouveau» only
export const LeadStatusBadge = ({ status, className }: { status: LeadStatus; className?: string }) => {
  const t = useTranslations();
  return (
    <Badge variant={LEAD_VARIANT[status]} className={className}>
      {status === "new" ? <FoundMarker decorative className="size-[7px]" /> : null}
      {t(LEAD_STATUS_LABEL_KEYS[status])}
    </Badge>
  );
};

export const leadStatusVariant = (status: LeadStatus) => LEAD_VARIANT[status];
