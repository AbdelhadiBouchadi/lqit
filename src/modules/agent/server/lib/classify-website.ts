import type { SocialKind } from "@/modules/leads/constants";

export type UrlClass = "own_site" | "social" | "link_in_bio" | "messaging" | "map" | "unknown";

export interface ClassifiedUrl {
  url: string;
  kind: UrlClass;
  // set for social, link-in-bio and messaging links, so the lead can show the right icon
  social?: SocialKind;
}

const SOCIAL_HOSTS: Record<string, SocialKind> = {
  "facebook.com": "facebook",
  "fb.com": "facebook",
  "fb.me": "facebook",
  "m.facebook.com": "facebook",
  "instagram.com": "instagram",
  "instagr.am": "instagram",
  "tiktok.com": "tiktok",
  "x.com": "other",
  "twitter.com": "other",
  "linkedin.com": "other",
  "youtube.com": "other",
  "youtu.be": "other",
  "pinterest.com": "other",
  "snapchat.com": "other",
};

const LINK_IN_BIO_HOSTS = ["linktr.ee", "linktree.com", "beacons.ai", "bio.link", "lnk.bio", "taplink.cc", "carrd.co", "linkin.bio"];
export const WHATSAPP_HOSTS = ["wa.me", "api.whatsapp.com", "whatsapp.com", "chat.whatsapp.com"];
const MESSAGING_HOSTS = [...WHATSAPP_HOSTS, "t.me", "m.me"];
const MAP_HOSTS = ["maps.google.com", "goo.gl", "maps.app.goo.gl", "g.page", "maps.apple.com", "waze.com", "openstreetmap.org"];
// a shortener hides where it leads: it is neither a site we can judge nor a social page
const SHORTENER_HOSTS = ["bit.ly", "tinyurl.com", "ow.ly", "t.co", "rebrand.ly", "cutt.ly", "shorturl.at", "is.gd"];
// a page on a platform that hosts thousands of businesses is not the business's own site
const PLATFORM_HOSTS = ["google.com", "business.site", "sites.google.com", "tripadvisor.com", "tripadvisor.fr", "glovoapp.com", "jumia.ma"];

export const matches = (host: string, list: readonly string[]) => list.some((item) => host === item || host.endsWith(`.${item}`));

export const bareHost = (hostname: string) => hostname.toLowerCase().replace(/^(www\d?|m|web|mobile)\./, "");

export const withProtocol = (url: string, protocol: "http:" | "https:") => {
  const next = new URL(url);
  next.protocol = protocol;
  return next.href;
};

// Overture often stores «www.example.ma» without a scheme
export const parseLooseUrl = (raw: string): URL | null => {
  const trimmed = raw.trim();
  if (!trimmed || /\s/.test(trimmed)) return null;
  try {
    const url = new URL(/^[a-z][a-z0-9+.-]*:/i.test(trimmed) ? trimmed : `https://${trimmed}`);
    if (url.protocol !== "http:" && url.protocol !== "https:") return null;
    if (!url.hostname.includes(".")) return null;
    return url;
  } catch {
    return null;
  }
};

export const classifyWebsite = (raw: string): ClassifiedUrl | null => {
  const url = parseLooseUrl(raw);
  if (!url) return null;
  const host = bareHost(url.hostname);
  const href = url.href;

  if (url.hostname.toLowerCase() === "maps.google.com" || (host === "google.com" && url.pathname.startsWith("/maps"))) {
    return { url: href, kind: "map" };
  }
  if (matches(host, MAP_HOSTS)) return { url: href, kind: "map" };
  if (matches(host, MESSAGING_HOSTS)) return { url: href, kind: "messaging", social: "whatsapp" };
  if (matches(host, LINK_IN_BIO_HOSTS)) return { url: href, kind: "link_in_bio", social: "link_in_bio" };
  const social = Object.entries(SOCIAL_HOSTS).find(([domain]) => host === domain || host.endsWith(`.${domain}`));
  if (social) return { url: href, kind: "social", social: social[1] };
  if (matches(host, SHORTENER_HOSTS) || matches(host, PLATFORM_HOSTS)) return { url: href, kind: "unknown" };
  return { url: href, kind: "own_site" };
};

// «example.ma» for an own site: the key that stops one business being saved twice
export const normalizeDomain = (raw: string): string | null => {
  const url = parseLooseUrl(raw);
  return url ? bareHost(url.hostname).replace(/\.$/, "") : null;
};

export interface SortedUrls {
  ownSite: ClassifiedUrl | null;
  socials: ClassifiedUrl[];
}

// the first own site wins; every social, link-in-bio and messaging link is kept once
export const sortUrls = (urls: readonly string[]): SortedUrls => {
  let ownSite: ClassifiedUrl | null = null;
  const socials: ClassifiedUrl[] = [];
  const seen = new Set<string>();
  for (const raw of urls) {
    const classified = classifyWebsite(raw);
    if (!classified || seen.has(classified.url)) continue;
    seen.add(classified.url);
    if (classified.kind === "own_site") ownSite ??= classified;
    else if (classified.kind === "social" || classified.kind === "link_in_bio" || classified.kind === "messaging") {
      socials.push(classified);
    }
  }
  return { ownSite, socials };
};
