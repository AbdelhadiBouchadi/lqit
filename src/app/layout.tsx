import type { Metadata } from 'next';
import { headers } from 'next/headers';
import { NextIntlClientProvider } from 'next-intl';
import { getTranslations } from 'next-intl/server';
import { NuqsAdapter } from 'nuqs/adapters/next/app';

import { ThemeProvider } from '@/components/providers/theme-provider';
import { AppToaster } from '@/components/shared/app-toaster';
import { TooltipProvider } from '@/components/ui/tooltip';
import { env } from '@/env';
import { fontVariables } from '@/lib/fonts';
import { TRPCReactProvider } from '@/trpc/client';

import './globals.css';

export const generateMetadata = async (): Promise<Metadata> => {
  const t = await getTranslations('app');
  return {
    // Absolute URLs for the Open Graph image and the manifest icons.
    metadataBase: new URL(env.NEXT_PUBLIC_APP_URL),
    // Pages return only their own title; this template adds the app name.
    title: { default: t('name'), template: `%s · ${t('name')}` },
    description: t('description'),
  };
};

/**
 * Providers, outermost first: the theme (so the toaster and every portal read it), i18n, URL state, data, then Base
 * UI's tooltip provider (one shared delay for every tooltip). next-themes' blocking script sets `.dark` / `.light` on
 * <html> before first paint, hence suppressHydrationWarning, which covers <html> itself and nothing below.
 */
const RootLayout = async ({ children }: LayoutProps<'/'>) => {
  // the CSP blocks next-themes' inline script without it; Next.js stamps its own scripts by itself
  const nonce = (await headers()).get('x-nonce') ?? undefined;

  return (
    <html lang="fr" suppressHydrationWarning className={fontVariables}>
      <body className="min-h-dvh antialiased">
        <ThemeProvider nonce={nonce}>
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
        </ThemeProvider>
      </body>
    </html>
  );
};

export default RootLayout;
