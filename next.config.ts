import type { NextConfig } from "next";
import createNextIntlPlugin from "next-intl/plugin";

// Validates every variable at startup: a bad env fails `next dev` and `next build`, not a request later.
import "./src/env";

const withNextIntl = createNextIntlPlugin(); // finds src/i18n/request.ts

const nextConfig: NextConfig = {
  typedRoutes: true,
  devIndicators: false,
  // Cache Components stays off: every page reads headers() for the session first (docs/03-trpc.md §7).
};

export default withNextIntl(nextConfig);
