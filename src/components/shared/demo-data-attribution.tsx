import { FlaskConicalIcon } from "lucide-react";
import { useTranslations } from "next-intl";

import { cn } from "@/lib/utils";

// the demo's places are invented, so crediting Overture or OpenStreetMap for them would be false
export const DemoDataAttribution = ({ className }: { className?: string }) => {
  const t = useTranslations("demo");
  return (
    <p data-slot="demo-data-attribution" className={cn("flex items-center gap-1.5 text-xs text-muted-foreground", className)}>
      <FlaskConicalIcon aria-hidden className="size-3.5 shrink-0" />
      <span>{t("data")}</span>
    </p>
  );
};
