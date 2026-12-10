import { useTranslations } from "next-intl";

import { FoundMarker } from "@/components/shared/found-marker";
import { Badge } from "@/components/ui/badge";

import type { SampleLeadStatus } from "../../constants";

const LEAD_VARIANT = {
  new: "status-new",
  qualified: "status-qualified",
  contacted: "status-contacted",
  won: "status-won",
  lost: "status-lost",
  discarded: "status-discarded",
} as const satisfies Record<SampleLeadStatus, string>;

/** The citron square goes on «Nouveau» only. */
export const LeadStatusBadge = ({ status }: { status: SampleLeadStatus }) => {
  const t = useTranslations("system.leadStatus");
  return (
    <Badge variant={LEAD_VARIANT[status]}>
      {status === "new" ? <FoundMarker decorative className="size-[7px]" /> : null}
      {t(status)}
    </Badge>
  );
};

export { RunStatusBadge } from "@/components/shared/run-status-badge";
