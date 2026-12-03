import type { LucideIcon } from "lucide-react";
import type { ReactNode } from "react";

import { Empty, EmptyContent, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from "@/components/ui/empty";
import { cn } from "@/lib/utils";

interface Props {
  icon: LucideIcon;
  title: ReactNode;
  description?: ReactNode;
  /** One button: the next step («Nouvelle recherche», «Réinitialiser les filtres»). */
  action?: ReactNode;
  /** `destructive` is ErrorState's tone; an empty list stays `default`. */
  tone?: "default" | "destructive";
  className?: string;
  role?: "alert" | "status";
}

/**
 * The one way to show "nothing here": icon tile, title, description, optional action (leads-empty.png).
 * An empty screen is an invitation to act, so the action names the next step.
 */
export const EmptyState = ({ icon: Icon, title, description, action, tone = "default", className, role }: Props) => (
  <Empty data-tone={tone} role={role} className={cn("rounded-xl border border-solid bg-card px-6 py-10", className)}>
    <EmptyHeader className="gap-2">
      <EmptyMedia
        variant="icon"
        className={cn(
          "mb-1 size-10 rounded-lg border [&_svg:not([class*='size-'])]:size-5",
          tone === "destructive"
            ? "bg-[color-mix(in_oklab,var(--destructive)_10%,var(--background))] text-destructive"
            : "bg-muted text-primary",
        )}
      >
        <Icon aria-hidden />
      </EmptyMedia>
      <EmptyTitle className="text-[15px] font-semibold tracking-normal">{title}</EmptyTitle>
      {description ? <EmptyDescription className="max-w-[36ch] text-[13.5px]">{description}</EmptyDescription> : null}
    </EmptyHeader>
    {action ? <EmptyContent className="mt-1.5">{action}</EmptyContent> : null}
  </Empty>
);
