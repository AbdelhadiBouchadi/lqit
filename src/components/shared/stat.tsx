import { useFormatter } from "next-intl";
import type { ReactNode } from "react";

import { cn } from "@/lib/utils";

interface Props {
  /** A number is formatted in French («21 380»); a string («≤ 10») is shown as given. */
  value: number | string;
  label: ReactNode;
  className?: string;
}

/** A key figure: Martian Mono value over a 13px muted label (the run's usage card, the completed-run summary). */
export const Stat = ({ value, label, className }: Props) => {
  const format = useFormatter();

  return (
    <div data-slot="stat" className={cn("grid gap-0.5", className)}>
      <span className="font-mono text-2xl leading-tight font-medium tracking-[-0.03em] tabular-nums">
        {typeof value === "number" ? format.number(value, "integer") : value}
      </span>
      <span className="text-[13px] text-muted-foreground">{label}</span>
    </div>
  );
};
