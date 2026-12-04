import { defaultShouldDehydrateQuery, QueryClient } from "@tanstack/react-query";
import superjson from "superjson";

/** One factory for both sides: the server (per request, via getQueryClient) and the browser (singleton). */
export function makeQueryClient() {
  return new QueryClient({
    defaultOptions: {
      // Never 0: the client would refetch everything the server sent with the page.
      queries: { staleTime: 30 * 1000 },
      dehydrate: {
        serializeData: superjson.serialize,
        // Pending queries dehydrate too, so `void prefetchQuery` streams instead of blocking the page.
        shouldDehydrateQuery: (query) =>
          defaultShouldDehydrateQuery(query) || query.state.status === "pending",
      },
      hydrate: { deserializeData: superjson.deserialize },
    },
  });
}
