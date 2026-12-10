"use client";

import { MapIcon } from "lucide-react";
import { useTranslations } from "next-intl";

import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { cn } from "@/lib/utils";

const OVERTURE_ATTRIBUTION_URL = "https://docs.overturemaps.org/attribution/";
const FOURSQUARE_NOTICE_URL = "https://opensource.foursquare.com/places-notice-txt/";

const linkClass = "underline decoration-border underline-offset-3 hover:text-foreground hover:decoration-current";

// Overture's licences ask for the credit wherever its places show, with each source's licence one click away
export const OvertureAttribution = ({ className }: { className?: string }) => {
  const t = useTranslations("common.overture");
  return (
    <p data-slot="overture-attribution" className={cn("flex items-center gap-1.5 text-xs text-muted-foreground", className)}>
      <MapIcon aria-hidden className="size-3.5 shrink-0" />
      <span>{t("attribution")}</span>
      <span aria-hidden>·</span>
      <Popover>
        <PopoverTrigger className={cn("rounded-sm focus-visible:outline-2 focus-visible:outline-ring", linkClass)}>
          {t("licences")}
        </PopoverTrigger>
        <PopoverContent className="w-80 text-xs">
          <div className="grid gap-2">
            <p>{t("intro")}</p>
            <ul className="grid list-disc gap-1.5 pl-4">
              <li>{t("cdla")}</li>
              <li>
                {t("foursquare")}{" "}
                <a href={FOURSQUARE_NOTICE_URL} target="_blank" rel="noreferrer" className={linkClass}>
                  {t("foursquareNotice")}
                </a>
              </li>
              <li>{t("alltheplaces")}</li>
            </ul>
            <a href={OVERTURE_ATTRIBUTION_URL} target="_blank" rel="noreferrer" className={linkClass}>
              {t("more")}
            </a>
          </div>
        </PopoverContent>
      </Popover>
    </p>
  );
};
