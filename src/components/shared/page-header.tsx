import type { ReactNode } from "react";

import { cn } from "@/lib/utils";

interface Props {
  title: ReactNode;
  description?: ReactNode;
  /** A status badge beside the title (a run's «En cours»). */
  badge?: ReactNode;
  /** Buttons, right-aligned; they wrap under the title on narrow screens. */
  actions?: ReactNode;
  className?: string;
}

/** Every screen's title block: Alexandria title, muted description, actions on the right. */
export const PageHeader = ({ title, description, badge, actions, className }: Props) => (
  <header data-slot="page-header" className={cn("flex flex-wrap items-end justify-between gap-x-4 gap-y-3", className)}>
    <div className="grid min-w-0 gap-1">
      <div className="flex flex-wrap items-center gap-2.5">
        <h1 className="font-display text-2xl leading-tight font-semibold tracking-[-0.02em] text-balance md:text-[28px]">
          {title}
        </h1>
        {badge}
      </div>
      {description ? <p className="max-w-[70ch] text-sm text-pretty text-muted-foreground">{description}</p> : null}
    </div>
    {actions ? <div className="flex flex-wrap items-center gap-2">{actions}</div> : null}
  </header>
);
