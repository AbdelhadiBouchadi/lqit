import { getRequestConfig } from "next-intl/server";

import { APP_TIME_ZONE } from "@/constants";

import { formats } from "./formats";

/**
 * One locale, no [locale] segment, no i18n proxy (docs/08-i18n.md §1).
 * Found by the next-intl plugin in next.config.ts; NextIntlClientProvider inherits all of it.
 */
export default getRequestConfig(async () => ({
  locale: "fr",
  timeZone: APP_TIME_ZONE,
  formats,
  // One "now" per request, inherited by NextIntlClientProvider: server and client format «il y a 2 h» from the same
  // instant, so relative times never cause a hydration mismatch (useNow then ticks on the client).
  now: new Date(),
  messages: (await import("../messages/fr.json")).default,
}));
