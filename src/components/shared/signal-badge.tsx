import { CircleAlertIcon, GaugeIcon, GlobeXIcon, LockOpenIcon, type LucideIcon, Share2Icon } from "lucide-react";
import { useTranslations } from "next-intl";

import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";
import type { NeedSignalIcon, NeedSignalKey } from "@/modules/icps/constants";
import { getNeedSignal } from "@/modules/icps/lib/describe-icp-query";

export const SIGNAL_ICONS: Record<NeedSignalIcon, LucideIcon> = {
  globeX: GlobeXIcon,
  circleAlert: CircleAlertIcon,
  gauge: GaugeIcon,
  lockOpen: LockOpenIcon,
  share: Share2Icon,
};

interface Props {
  signal: NeedSignalKey;
  // «Signaux les plus fréquents» shows how many leads carry it
  count?: number;
  className?: string;
}

// the chip key is the short label: «Réseaux seuls» fits a table cell, «Réseaux sociaux seuls» doesn't
export const SignalBadge = ({ signal, count, className }: Props) => {
  const t = useTranslations();
  const found = getNeedSignal(signal);
  if (!found) return null;
  const Icon = SIGNAL_ICONS[found.icon];
  return (
    <Badge variant="secondary" className={cn("border font-normal", className)}>
      <Icon aria-hidden />
      <span className="truncate">{t(found.chipKey)}</span>
      {count !== undefined ? <span className="font-mono tabular-nums text-muted-foreground">{count}</span> : null}
    </Badge>
  );
};
