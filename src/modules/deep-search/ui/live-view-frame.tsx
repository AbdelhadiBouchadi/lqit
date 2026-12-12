"use client";

import { useQuery } from "@tanstack/react-query";
import { useTranslations } from "next-intl";
import { useEffect, useRef, useState } from "react";

import { Spinner } from "@/components/ui/spinner";
import { cn } from "@/lib/utils";
import { useTRPC } from "@/trpc/client";

import { DEEP_ACTIVE_POLL_MS, DEEP_VIEWPORT } from "../constants";
import { LIVE_VIEW_DISCONNECTED, LIVE_VIEW_ORIGIN } from "../live-view";

interface Props {
  analysisId: string;
  interactive: boolean;
  onDisconnected: () => void;
}

// the 1280×800 browser drawn at the width it is given, read-only or not
const useScale = () => {
  const ref = useRef<HTMLDivElement>(null);
  const [scale, setScale] = useState(1);
  useEffect(() => {
    const element = ref.current;
    if (!element) return;
    const observer = new ResizeObserver(([entry]) => {
      if (entry) setScale(Math.min(1, entry.contentRect.width / DEEP_VIEWPORT.width));
    });
    observer.observe(element);
    return () => observer.disconnect();
  }, []);
  return { ref, scale };
};

export const LiveViewFrame = ({ analysisId, interactive, onDisconnected }: Props) => {
  const t = useTranslations("deepSearch");
  const trpc = useTRPC();
  const { ref, scale } = useScale();
  // anyone holding this url can drive the browser: asked for each time, never cached, never in the url bar
  // asked again until it comes: the session may not be up yet, or one lookup failed. The frame only exists while the analysis is live
  const { data } = useQuery({
    ...trpc.deepSearch.getLiveView.queryOptions({ analysisId }),
    staleTime: 0,
    gcTime: 0,
    refetchOnWindowFocus: false,
    refetchInterval: (query) => (query.state.data?.url ? false : DEEP_ACTIVE_POLL_MS),
  });
  const frameRef = useRef<HTMLIFrameElement>(null);
  // read-only again: keys typed into the frame would still reach the browser, so focus leaves it
  useEffect(() => {
    if (!interactive && frameRef.current && document.activeElement === frameRef.current) ref.current?.focus({ preventScroll: true });
  }, [interactive, ref]);

  const onDisconnectedRef = useRef(onDisconnected);
  useEffect(() => {
    onDisconnectedRef.current = onDisconnected;
  }, [onDisconnected]);
  useEffect(() => {
    const listen = (event: MessageEvent) => {
      if (event.origin === LIVE_VIEW_ORIGIN && event.data === LIVE_VIEW_DISCONNECTED) onDisconnectedRef.current();
    };
    window.addEventListener("message", listen);
    return () => window.removeEventListener("message", listen);
  }, []);

  return (
    <div ref={ref} tabIndex={-1} className="relative w-full overflow-hidden bg-muted outline-none" style={{ height: DEEP_VIEWPORT.height * scale }}>
      {data?.url ? (
        <iframe
          ref={frameRef}
          tabIndex={interactive ? 0 : -1}
          src={data.url}
          title={t("liveViewTitle")}
          sandbox="allow-same-origin allow-scripts"
          allow="clipboard-read; clipboard-write"
          referrerPolicy="no-referrer"
          className={cn("absolute top-0 left-0 origin-top-left border-0 bg-background", interactive ? "pointer-events-auto" : "pointer-events-none")}
          style={{ width: DEEP_VIEWPORT.width, height: DEEP_VIEWPORT.height, transform: `scale(${scale})` }}
        />
      ) : (
        <div className="flex h-full items-center justify-center gap-2 text-sm text-muted-foreground">
          <Spinner aria-hidden className="size-4" />
          {t("strip.opening")}
        </div>
      )}
    </div>
  );
};
