"use client";

import { InfoIcon } from "lucide-react";
import { useTranslations } from "next-intl";

import { CreateAccountButton } from "@/modules/auth/ui/create-account-button";

import { useIsDemo } from "../hooks/use-is-demo";

// not dismissible: on the shared account every launch is refused, and the banner is the reason why
export const DemoBanner = () => {
  const t = useTranslations("demo");
  const isDemo = useIsDemo();
  if (!isDemo) return null;

  return (
    <div
      role="note"
      className="flex flex-wrap items-center gap-x-4 gap-y-2 border-b bg-accent px-3 py-2.5 text-[13px] text-accent-foreground md:px-4"
    >
      <p className="flex min-w-0 flex-1 basis-80 items-start gap-2.5">
        <InfoIcon aria-hidden className="mt-0.5 size-4 shrink-0" />
        <span>{t.rich("banner", { b: (chunks) => <strong className="font-semibold">{chunks}</strong> })}</span>
      </p>
      <CreateAccountButton size="sm" className="shrink-0 bg-background" />
    </div>
  );
};
