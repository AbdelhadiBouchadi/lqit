import "server-only";

import { isDemoUser } from "@/lib/demo";

import replayJson from "../demo/replay.json";
import { DEMO_REPLAY_BATCH_ID } from "../constants";
import { replayFileSchema } from "../schemas";

// parsed once at load: a bad export fails the build's page data, never a visitor's page
const replay = replayFileSchema.parse(replayJson);

export const demoReplay = () => replay;

// only the demo account's own batch carries it, so no real batch ever renders the player
export const replayFor = (user: { email: string }, batchId: string) => {
  if (batchId !== DEMO_REPLAY_BATCH_ID || !isDemoUser(user)) return null;
  const { real, recordedAt, domain, durationSeconds, chapters } = replay;
  return { real, recordedAt, domain, durationSeconds, chapters };
};
