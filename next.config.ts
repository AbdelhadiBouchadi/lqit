import type { NextConfig } from "next";
import createNextIntlPlugin from "next-intl/plugin";

// Validates every variable at startup: a bad env fails `next dev` and `next build`, not a request later.
import "./src/env";

const withNextIntl = createNextIntlPlugin();

// The CSP is per request (it carries a nonce), so it's set in src/proxy.ts, not here
const securityHeaders = [
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "X-Frame-Options", value: "DENY" },
  { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=(), payment=(), usb=()" },
  // harmless on *.vercel.app, which is HTTPS already; it starts to matter with a custom domain
  { key: "Strict-Transport-Security", value: "max-age=63072000; includeSubDomains" },
];

const nextConfig: NextConfig = {
  typedRoutes: true,
  devIndicators: false,
  poweredByHeader: false,
  // Cache Components stays off: every page reads headers() for the session first, which the CSP nonce also needs
  async headers() {
    return [{ source: "/:path*", headers: securityHeaders }];
  },
};

export default withNextIntl(nextConfig);
