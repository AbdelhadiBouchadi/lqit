import { bareHost, classifyWebsite, normalizeDomain, parseLooseUrl } from "../lib/classify-website";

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

// whole first segments, with or without .php: /watch and /login.php are routes, /watchmaker a profile
const BLOCKED_ROUTES = /^\/(search|login|explore|watch|groups|hashtag|sharer|share|dialog|checkpoint|recover|l|accounts)(\.php)?(\/|$)/i;

export const socialPageOf = (raw: string): { url: string; network: "facebook" | "instagram" } | null => {
  const url = parse(raw);
  if (!url) return null;
  const network = SOCIAL_PAGE_HOSTS[bareHost(url.hostname)];
  // a profile, not the network's home page or a search
  const path = url.pathname.replace(/\/+$/, "");
  if (!network || path.length < 2 || BLOCKED_ROUTES.test(path)) return null;
  // a Facebook page without a name of its own: the id is the page, every other query string is dropped
  if (network === "facebook" && path === "/profile.php") {
    const id = url.searchParams.get("id");
    return id && /^\d+$/.test(id) ? { url: `https://www.facebook.com/profile.php?id=${id}`, network } : null;
  }
  return { url: `https://www.${bareHost(url.hostname)}${path}`, network };
};

export interface AllowList {
  allows: (url: string) => boolean;
  // the one social page of this analysis; a second one is refused
  chooseSocial: (url: string) => boolean;
  openSearch: () => void;
  readonly socialUrl: string | null;
}

// the lead's own host, its domain and the www twin, one DuckDuckGo results page, one Facebook or Instagram page; nothing else
export const createAllowList = ({ website, socialUrl = null }: { website: string | null; socialUrl?: string | null }): AllowList => {
  const ownSite = website && classifyWebsite(website)?.kind === "own_site";
  const domain = ownSite ? normalizeDomain(website) : null;
  // normalizeDomain drops m. and web.: the site's exact host is kept too, or m.example.ma would refuse itself
  const ownHost = ownSite ? (parseLooseUrl(website)?.hostname.toLowerCase().replace(/\.$/, "") ?? null) : null;
  let social = socialUrl ? socialPageOf(socialUrl) : null;
  let searchOpen = false;

  const allows = (raw: string) => {
    const url = parse(raw);
    if (!url) return false;
    const host = url.hostname.toLowerCase().replace(/\.$/, "");
    if (isGoogleHost(host)) return false;
    if (domain && (host === ownHost || host === domain || host === `www.${domain}`)) return true;
    if (searchOpen && host === DUCKDUCKGO_HOST && url.pathname.startsWith("/html")) return true;
    if (social) {
      const chosen = new URL(social.url);
      const bare = bareHost(chosen.hostname);
      const sameNetwork = host === bare || host === `www.${bare}` || host === `m.${bare}`;
      const path = url.pathname.replace(/\/+$/, "");
      if (sameNetwork && chosen.pathname === "/profile.php") return path === "/profile.php" && url.searchParams.get("id") === chosen.searchParams.get("id");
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
