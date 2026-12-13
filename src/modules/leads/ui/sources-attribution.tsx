"use client";

import { DemoDataAttribution } from "@/components/shared/demo-data-attribution";
import { OsmAttribution } from "@/components/shared/osm-attribution";
import { OvertureAttribution } from "@/components/shared/overture-attribution";
import { cn } from "@/lib/utils";
import { useIsDemo } from "@/modules/dashboard/hooks/use-is-demo";

type Source = "overture" | "osm";

// each credit shows when its source is on the page; the licences ask for no more and no less
export const SourcesAttribution = ({ sources, className }: { sources: readonly Source[]; className?: string }) => {
  const has = new Set(sources);
  const isDemo = useIsDemo();
  if (has.size === 0) return null;
  if (isDemo) return <DemoDataAttribution className={className} />;
  return (
    <div className={cn("flex flex-wrap items-center gap-x-4 gap-y-1", className)}>
      {has.has("overture") ? <OvertureAttribution /> : null}
      {has.has("osm") ? <OsmAttribution className="text-xs" /> : null}
    </div>
  );
};
