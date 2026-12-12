import "server-only";

import Browserbase from "@browserbasehq/sdk";

import { env } from "@/env";

let client: Browserbase | null = null;

const browserbaseClient = () => {
  if (!env.BROWSERBASE_API_KEY) return null;
  client ??= new Browserbase({ apiKey: env.BROWSERBASE_API_KEY });
  return client;
};

// the url gives control of the browser: returned to its owner only, never stored or logged
export const liveViewUrl = async (sessionId: string) => {
  const bb = browserbaseClient();
  if (!bb) return null;
  const live = await bb.sessions.debug(sessionId);
  const url = new URL(live.debuggerFullscreenUrl);
  url.searchParams.set("navbar", "false");
  return url.toString();
};

// «Arrêter l'analyse» closes the browser itself, in case the canceled task never reaches its finally
export const releaseSession = async (sessionId: string) => {
  const bb = browserbaseClient();
  if (!bb) return;
  await bb.sessions.update(sessionId, {
    status: "REQUEST_RELEASE",
    ...(env.BROWSERBASE_PROJECT_ID ? { projectId: env.BROWSERBASE_PROJECT_ID } : {}),
  });
};

// a crashed deep search never reaches its own cleanup; onFailure deletes the upload it recorded
export const deleteExtension = async (extensionId: string) => {
  const bb = browserbaseClient();
  if (!bb) return;
  await bb.extensions.delete(extensionId);
};
