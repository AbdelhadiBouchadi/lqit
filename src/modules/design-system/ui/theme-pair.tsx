import { getTranslations } from "next-intl/server";
import type { ReactNode } from "react";

import { cn } from "@/lib/utils";

interface Props {
  title: ReactNode;
  children: ReactNode;
  /** Wide samples (table, forms) stack light over dark instead of sitting side by side. */
  stacked?: boolean;
}

/**
 * One section of /systeme: the same sample in the light theme and in `.dark`, so both are reviewed together.
 * The `.dark` and `.light` classes rescope every token for their subtree, whatever the app theme. Two limits: `dark:`
 * utilities match any `.dark` ancestor, so in the dark app they also apply inside the «Clair» half; and popups and
 * toasts render in <body>, so they follow the app theme, not the half they were opened from.
 */
export const ThemePair = async ({ title, children, stacked = false }: Props) => {
  const t = await getTranslations("system");

  return (
    <section className="grid gap-3">
      <h2 className="font-display text-lg font-semibold tracking-[-0.01em]">{title}</h2>
      <div className={cn("grid gap-4", !stacked && "xl:grid-cols-2")}>
        {(["light", "dark"] as const).map((theme) => (
          <div
            key={theme}
            data-theme-sample={theme}
            className={cn("grid min-w-0 content-start gap-3 rounded-xl border bg-background p-4 text-foreground", theme)}
          >
            <span className="text-xs font-medium text-muted-foreground">{t(theme)}</span>
            {children}
          </div>
        ))}
      </div>
    </section>
  );
};
