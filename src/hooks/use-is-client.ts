import { useSyncExternalStore } from "react";

// Nothing to subscribe to: the value only flips once, from the server snapshot to the client one, at hydration.
const subscribe = () => () => undefined;
const getSnapshot = () => true;
const getServerSnapshot = () => false;

/**
 * `false` on the server and during hydration, `true` after. For values only the browser knows (next-themes' `theme`
 * from localStorage): render them once this is true, so the server HTML and the first client render match.
 * Built on useSyncExternalStore, not `useEffect(() => setMounted(true))` (react-hooks/set-state-in-effect).
 */
export const useIsClient = () => useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);
