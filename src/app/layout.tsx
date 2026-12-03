import type { Metadata } from "next";
import { NextIntlClientProvider } from "next-intl";
import { getTranslations } from "next-intl/server";
import { NuqsAdapter } from "nuqs/adapters/next/app";

import { Toaster } from "@/components/ui/sonner";
import { env } from "@/env";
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
 * Providers, outermost first: i18n (every component may translate), URL state, then data.
 * Fonts are the system stack for now; brand fonts arrive in 01-design-system.
 */
const RootLayout = async ({ children }: LayoutProps<"/">) => (
  <html lang="fr" suppressHydrationWarning>
    <body className="min-h-dvh antialiased">
      {/* v4: inherits locale, messages, time zone and formats from src/i18n/request.ts */}
      <NextIntlClientProvider>
        <NuqsAdapter>
          <TRPCReactProvider>
            {children}
            <Toaster />
          </TRPCReactProvider>
        </NuqsAdapter>
      </NextIntlClientProvider>
    </body>
  </html>
);

export default RootLayout;
