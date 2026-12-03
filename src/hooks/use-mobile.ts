import { useSyncExternalStore } from "react";

const MOBILE_BREAKPOINT = 768;
const QUERY = `(max-width: ${MOBILE_BREAKPOINT - 1}px)`;

const subscribe = (onChange: () => void) => {
  const mql = window.matchMedia(QUERY);
  mql.addEventListener("change", onChange);
  return () => mql.removeEventListener("change", onChange);
};

const getSnapshot = () => window.matchMedia(QUERY).matches;

/** The server renders the desktop layout; the client corrects it at hydration without a second effect pass. */
const getServerSnapshot = () => false;

/**
 * shadcn's hook, rewritten on useSyncExternalStore: same contract (true below 768px), but no setState inside an
 * effect (react-hooks/set-state-in-effect) and no tearing between components reading it in one render.
 */
export function useIsMobile() {
  return useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);
}
