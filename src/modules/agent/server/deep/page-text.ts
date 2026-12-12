import { cleanText } from "../lib/clean-text";
import { bareHost, classifyWebsite, matches, parseLooseUrl, WHATSAPP_HOSTS } from "../lib/classify-website";
import { socialPageOf } from "./allow-list";
import type { PageLink } from "./browser";

const SNIPPET_MAX = 160;

// a quote cut from the text itself, so it passes the evidence check by construction
export const snippetAround = (text: string, pattern: RegExp, max = SNIPPET_MAX): string | null => {
  const clean = cleanText(text);
  const match = pattern.exec(clean);
  if (!match) return null;
  const start = Math.max(0, match.index - Math.floor((max - match[0].length) / 2));
  return clean.slice(start, start + max).trim();
};

export const firstLine = (text: string, max = SNIPPET_MAX) => {
  const line = text.split(/\n+/).map(cleanText).find((part) => part.length >= 8) ?? cleanText(text);
  return line.slice(0, max);
};

// DuckDuckGo's html page wraps each result as //duckduckgo.com/l/?uddg=<the real url>
export const unwrapResultUrl = (href: string): string | null => {
  try {
    const url = new URL(href, "https://html.duckduckgo.com");
    const target = url.searchParams.get("uddg");
    return target ? decodeURIComponent(target) : url.href;
  } catch {
    return null;
  }
};

export const firstSocialResult = (links: readonly PageLink[]) => {
  for (const link of links) {
    const target = unwrapResultUrl(link.href);
    const page = target ? socialPageOf(target) : null;
    if (page) return page.url;
  }
  return null;
};

export interface ContactPaths {
  phone: boolean;
  whatsapp: boolean;
  email: boolean;
  social: boolean;
}

const MESSENGER_HOSTS = ["m.me", "t.me"];

export const contactPathsOf = (links: readonly PageLink[]): ContactPaths => {
  const paths: ContactPaths = { phone: false, whatsapp: false, email: false, social: false };
  for (const { href } of links) {
    if (href.startsWith("tel:")) paths.phone = true;
    else if (href.startsWith("mailto:")) paths.email = true;
    else {
      const kind = classifyWebsite(href);
      const host = parseLooseUrl(href)?.hostname.toLowerCase() ?? "";
      // only WhatsApp is the «WhatsApp» line; Telegram and Messenger are another way in, like a social page.
      // m.me is checked on the raw host: bareHost would read it as «me»
      if (kind?.kind === "messaging" && matches(bareHost(host), WHATSAPP_HOSTS)) paths.whatsapp = true;
      else if (kind?.kind === "messaging" || matches(host, MESSENGER_HOSTS) || kind?.kind === "social" || kind?.kind === "link_in_bio") paths.social = true;
    }
  }
  return paths;
};

// businesses whose customers usually book or order ahead; a site without that path is a gap worth quoting
const BOOKING_SECTORS = /restaurant|caf[eé]|dent|salon|coiff|hair|beaut|spa|hammam|clinic|cliniq|h[oô]tel|riad|fitness|gym|traiteur|pizz/i;
export const usuallyBooks = (category: string | null) => !!category && BOOKING_SECTORS.test(category);

export const BOOKING_LINK = /r[ée]serv|book|booking|commande|order|rendez|rdv/i;
export const PHONE_WORDS = /t[ée]l[ée]phone|appel|t[ée]l\s?[.:]|\+212|0[5-7]\d{2}/i;
export const WHATSAPP_WORDS = /whats\s?app|wa\.me/i;
