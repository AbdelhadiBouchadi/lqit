import type { Metadata } from "next";
import { NextIntlClientProvider } from "next-intl";
import { getTranslations } from "next-intl/server";
import { NuqsAdapter } from "nuqs/adapters/next/app";

import { AppToaster } from "@/components/shared/app-toaster";
import { TooltipProvider } from "@/components/ui/tooltip";
import { env } from "@/env";
import { fontVariables } from "@/lib/fonts";
import { TRPCReactProvider } from "@/trpc/client";

import "./globals.css";

export const generateMetadata = async (): Promise<Metadata> => {
  const t = await getTranslations("app");
  return {
    // Absolute URLs for the Open Graph image and the manifest icons.
    metadataBase: new URL(env.NEXT_PUBLIC_APP_URL),
    // Pages return only their own title; this template adds the app name.
    title: { default: t("name"), template: `%s · ${t("name")}` },
    description: t("description"),
  };
};

/**
 * Providers, outermost first: i18n (every component may translate), URL state, data, then Base UI's tooltip
 * provider (one shared delay for every tooltip, the collapsed sidebar's included).
 * The three brand fonts are self-hosted by next/font; their CSS variables sit on <html>.
 */
const RootLayout = async ({ children }: LayoutProps<"/">) => (
  <html lang="fr" className={fontVariables} suppressHydrationWarning>
    <body className="min-h-dvh antialiased">
      {/* v4: inherits locale, messages, time zone, formats and `now` from src/i18n/request.ts */}
      <NextIntlClientProvider>
        <NuqsAdapter>
          <TRPCReactProvider>
            <TooltipProvider>
              {children}
              <AppToaster />
            </TooltipProvider>
          </TRPCReactProvider>
        </NuqsAdapter>
      </NextIntlClientProvider>
    </body>
  </html>
);

export default RootLayout;
