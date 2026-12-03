import { MapIcon } from "lucide-react";
import { useTranslations } from "next-intl";

import { cn } from "@/lib/utils";

const OSM_COPYRIGHT_URL = "https://www.openstreetmap.org/copyright";

interface Props {
  className?: string;
}

/**
 * The ODbL credit every screen showing OpenStreetMap places must carry (run, leads list, lead page; the CSV export
 * carries it too). «Lieux : © les contributeurs d’OpenStreetMap, licence ODbL», the © part links to the licence.
 */
export const OsmAttribution = ({ className }: Props) => {
  const t = useTranslations("common.osm");

  return (
    <p data-slot="osm-attribution" className={cn("flex items-center gap-1.5 text-[13px] text-muted-foreground", className)}>
      <MapIcon aria-hidden className="size-3.5 shrink-0" />
      <span>
        {t.rich("attribution", {
          link: (chunks) => (
            <a
              href={OSM_COPYRIGHT_URL}
              target="_blank"
              rel="noreferrer"
              className="underline decoration-border underline-offset-3 hover:text-foreground hover:decoration-current"
            >
              {chunks}
            </a>
          ),
        })}
      </span>
    </p>
  );
};
