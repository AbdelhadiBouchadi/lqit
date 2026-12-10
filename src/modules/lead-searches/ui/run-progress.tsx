"use client";

import { useRealtimeRun } from "@trigger.dev/react-hooks";
import { useEffect, useRef } from "react";

import type { runLeadSearchTask } from "@/trigger/run-lead-search";

import { readRunMetadata, type RunMetadata } from "../lib/run-metadata";

interface Props {
  live: { runId: string; publicAccessToken: string };
  onComplete: () => void;
  children: (metadata: RunMetadata) => React.ReactNode;
}

// the only realtime subscription of this slice: metadata while the run is alive, then the stored row takes over
export const RunProgress = ({ live, onComplete, children }: Props) => {
  const onCompleteRef = useRef(onComplete);
  useEffect(() => {
    onCompleteRef.current = onComplete;
  }, [onComplete]);

  const { run } = useRealtimeRun<typeof runLeadSearchTask>(live.runId, {
    accessToken: live.publicAccessToken,
    skipColumns: ["payload", "output"],
    stopOnCompletion: true,
    onComplete: () => onCompleteRef.current(),
  });
  return <>{children(readRunMetadata(run?.metadata))}</>;
};
