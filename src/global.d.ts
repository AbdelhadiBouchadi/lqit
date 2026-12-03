import type { formats } from "@/i18n/formats";
import type messages from "@/messages/fr.json";

/** Type-safe message keys and format names: `t("home.titel")` or `format.dateTime(d, "shrot")` fail typecheck. */
declare module "next-intl" {
  interface AppConfig {
    Locale: "fr";
    Messages: typeof messages;
    Formats: typeof formats;
  }
}
