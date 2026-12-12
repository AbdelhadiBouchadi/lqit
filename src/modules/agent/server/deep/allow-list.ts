import { bareHost, classifyWebsite, normalizeDomain } from "../lib/classify-website";

export const DUCKDUCKGO_HOST = "html.duckduckgo.com";
const SOCIAL_PAGE_HOSTS: Record<string, "facebook" | "instagram"> = {
  "facebook.com": "facebook",
  "instagram.com": "instagram",
};

const parse = (raw: string): URL | null => {
  try {
    const url = new URL(raw);
    if (url.protocol !== "http:" && url.protocol !== "https:") return null;
    if (url.username || url.password) return null;
    if (url.port && url.port !== "80" && url.port !== "443") return null;
    return url;
  } catch {
    return null;
  }
};

// Google's terms forbid reading its pages, whatever list a url would otherwise pass
export const isGoogleHost = (hostname: string) => /(^|\.)google\.[a-z.]+$/i.test(hostname) || /(^|\.)goo\.gl$/i.test(hostname);

export const socialPageOf = (raw: string): { url: string; network: "facebook" | "instagram" } | null => {
  const url = parse(raw);
  if (!url) return null;
  const network = SOCIAL_PAGE_HOSTS[bareHost(url.hostname)];
  // a profile, not the network's home page or a search
  const path = url.pathname.replace(/\/+$/, "");
  if (!network || path.length < 2 || /^\/(search|login|explore|watch|groups|hashtag|sharer)/i.test(path)) return null;
  return { url: `https://www.${bareHost(url.hostname)}${path}`, network };
};

export interface AllowList {
  allows: (url: string) => boolean;
  // the one social page of this analysis; a second one is refused
  chooseSocial: (url: string) => boolean;
  openSearch: () => void;
  readonly socialUrl: string | null;
}

// the lead's domain and its www twin, one DuckDuckGo results page, one Facebook or Instagram page; nothing else
export const createAllowList = ({ website, socialUrl = null }: { website: string | null; socialUrl?: string | null }): AllowList => {
  const domain = website && classifyWebsite(website)?.kind === "own_site" ? normalizeDomain(website) : null;
  let social = socialUrl ? socialPageOf(socialUrl) : null;
  let searchOpen = false;

  const allows = (raw: string) => {
    const url = parse(raw);
    if (!url) return false;
    const host = url.hostname.toLowerCase().replace(/\.$/, "");
    if (isGoogleHost(host)) return false;
    if (domain && (host === domain || host === `www.${domain}`)) return true;
    if (searchOpen && host === DUCKDUCKGO_HOST && url.pathname.startsWith("/html")) return true;
    if (social) {
      const chosen = new URL(social.url);
      const bare = bareHost(chosen.hostname);
      const sameNetwork = host === bare || host === `www.${bare}` || host === `m.${bare}`;
      const path = url.pathname.replace(/\/+$/, "");
      if (sameNetwork && (path === chosen.pathname || path.startsWith(`${chosen.pathname}/`))) return true;
    }
    return false;
  };

  return {
    allows,
    chooseSocial: (raw) => {
      if (social) return socialPageOf(raw)?.url === social.url;
      social = socialPageOf(raw);
      return social !== null;
    },
    openSearch: () => {
      searchOpen = true;
    },
    get socialUrl() {
      return social?.url ?? null;
    },
  };
};
