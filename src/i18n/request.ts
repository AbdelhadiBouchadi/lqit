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
  messages: (await import("../messages/fr.json")).default,
}));
