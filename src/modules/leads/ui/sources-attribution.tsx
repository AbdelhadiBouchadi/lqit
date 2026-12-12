import { OsmAttribution } from "@/components/shared/osm-attribution";
import { OvertureAttribution } from "@/components/shared/overture-attribution";
import { cn } from "@/lib/utils";

type Source = "overture" | "osm";

// each credit shows when its source is on the page; the licences ask for no more and no less
export const SourcesAttribution = ({ sources, className }: { sources: readonly Source[]; className?: string }) => {
  const has = new Set(sources);
  if (has.size === 0) return null;
  return (
    <div className={cn("flex flex-wrap items-center gap-x-4 gap-y-1", className)}>
      {has.has("overture") ? <OvertureAttribution /> : null}
      {has.has("osm") ? <OsmAttribution className="text-xs" /> : null}
    </div>
  );
};
