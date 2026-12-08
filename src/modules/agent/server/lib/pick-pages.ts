import { decodeEntities } from "./html-to-text";

export const MAX_EXTRA_PAGES = 4;

// in priority order: what the company is, what it sells, where it delivers
const PAGE_KEYWORDS = [
  ["a-propos", "apropos", "about", "qui-sommes-nous", "notre-histoire", "entreprise"],
  ["produits", "products", "catalogue"],
  ["services", "prestations"],
  ["offre", "offres", "solutions"],
  ["livraison", "delivery", "shipping"],
  ["contact", "nous-contacter"],
] as const;

const SKIPPED_EXTENSIONS = /\.(?:pdf|jpe?g|png|gif|webp|svg|zip|docx?|xlsx?|mp4|mp3)$/i;

const bareHost = (hostname: string) => hostname.toLowerCase().replace(/^www\./, "");

export const extractLinks = (html: string, baseUrl: string): string[] => {
  const base = new URL(baseUrl);
  const links = new Set<string>();
  // quoted or bare: `href=/produits` is valid html and common in hand-written sites
  for (const [, double, single, bare] of html.matchAll(/<a\b[^>]*?\bhref\s*=\s*(?:"([^"]+)"|'([^']+)'|([^\s"'<>`=]+))/gi)) {
    const href = double ?? single ?? bare;
    if (!href) continue;
    let url: URL;
    try {
      url = new URL(decodeEntities(href.trim()), base);
    } catch {
      continue;
    }
    if (url.protocol !== "http:" && url.protocol !== "https:") continue;
    if (bareHost(url.hostname) !== bareHost(base.hostname)) continue;
    if (SKIPPED_EXTENSIONS.test(url.pathname)) continue;
    url.hash = "";
    url.search = "";
    links.add(url.href);
  }
  return [...links];
};

const keywordRank = (pathname: string): number => {
  let path: string;
  try {
    path = decodeURIComponent(pathname).toLowerCase();
  } catch {
    path = pathname.toLowerCase();
  }
  const segments = path.split(/[/._]+/).filter(Boolean);
  return PAGE_KEYWORDS.findIndex((group) =>
    segments.some((segment) => group.some((keyword) => segment === keyword || segment.startsWith(`${keyword}-`))),
  );
};

// one page per keyword group first, then the next best, shortest paths winning ties
export const pickPages = (homeHtml: string, homeUrl: string, max = MAX_EXTRA_PAGES): string[] => {
  const home = new URL(homeUrl);
  const homePath = home.pathname.replace(/\/$/, "");
  const ranked = extractLinks(homeHtml, homeUrl)
    .map((href) => ({ href, pathname: new URL(href).pathname }))
    .filter(({ pathname }) => pathname.replace(/\/$/, "") !== homePath)
    .map((link) => ({ ...link, rank: keywordRank(link.pathname) }))
    .filter(({ rank }) => rank >= 0)
    .sort((a, b) => a.rank - b.rank || a.pathname.length - b.pathname.length);

  const picked: string[] = [];
  const seenRanks = new Set<number>();
  for (const link of ranked) {
    if (picked.length >= max) break;
    if (seenRanks.has(link.rank)) continue;
    seenRanks.add(link.rank);
    picked.push(link.href);
  }
  for (const link of ranked) {
    if (picked.length >= max) break;
    if (!picked.includes(link.href)) picked.push(link.href);
  }
  return picked;
};
