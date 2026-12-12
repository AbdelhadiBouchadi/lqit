"use client";

import { useRealtimeRun } from "@trigger.dev/react-hooks";
import { useEffect, useRef } from "react";

import type { runDeepSearchTask } from "@/trigger/run-deep-search";

import { type DeepMetadata, readDeepMetadata } from "../lib/live-metadata";

interface Props {
  live: { runId: string; publicAccessToken: string };
  onComplete: () => void;
  children: (metadata: DeepMetadata) => React.ReactNode;
}

// the only realtime subscription of this slice: metadata while the batch runs, then the stored rows take over
export const DeepSearchProgress = ({ live, onComplete, children }: Props) => {
  const onCompleteRef = useRef(onComplete);
  useEffect(() => {
    onCompleteRef.current = onComplete;
  }, [onComplete]);

  const { run } = useRealtimeRun<typeof runDeepSearchTask>(live.runId, {
    accessToken: live.publicAccessToken,
    skipColumns: ["payload", "output"],
    stopOnCompletion: true,
    onComplete: () => onCompleteRef.current(),
  });
  return <>{children(readDeepMetadata(run?.metadata))}</>;
};
