import type { SiteContact } from "@/modules/leads/schemas";

import { classifyWebsite, type ClassifiedUrl } from "./classify-website";
import { decodeEntities } from "./html-to-text";

const MAX_CONTACTS = 6;
// Moroccan numbers: +212 or 0, then a 5, 6, 7 or 8 and eight digits, with any common separators
const PHONE = /(?:\+212|00212|\b0)[\s.-]?[5-8](?:[\s.-]?\d){8}\b/g;
const EMAIL = /\b[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}\b/gi;
const IMAGE_SUFFIX = /\.(?:png|jpe?g|gif|webp|svg)$/i;

export const normalizePhone = (raw: string) => {
  const digits = raw.replace(/\D/g, "");
  const national = digits.startsWith("00212") ? digits.slice(5) : digits.startsWith("212") ? digits.slice(3) : digits.replace(/^0/, "");
  return national.length === 9 ? `+212${national}` : null;
};

export const findContacts = (pages: readonly { url: string; text: string }[]): SiteContact[] => {
  const contacts: SiteContact[] = [];
  const seen = new Set<string>();
  const add = (contact: SiteContact) => {
    if (contacts.length >= MAX_CONTACTS || seen.has(contact.value)) return;
    seen.add(contact.value);
    contacts.push(contact);
  };
  for (const page of pages) {
    for (const match of page.text.matchAll(PHONE)) {
      const value = normalizePhone(match[0]);
      if (value) add({ kind: "phone", value, url: page.url });
    }
    for (const match of page.text.matchAll(EMAIL)) {
      const value = match[0].toLowerCase();
      // «logo@2x.png» matches the pattern, not an inbox
      if (!IMAGE_SUFFIX.test(value)) add({ kind: "email", value, url: page.url });
    }
  }
  return contacts;
};

// outbound links to social and messaging pages, from the html rather than the text
export const findSocialLinks = (html: string, baseUrl: string): ClassifiedUrl[] => {
  const found = new Map<string, ClassifiedUrl>();
  for (const [, double, single] of html.matchAll(/<a\b[^>]*?\bhref\s*=\s*(?:"([^"]+)"|'([^']+)')/gi)) {
    const href = double ?? single;
    if (!href) continue;
    let absolute: string;
    try {
      absolute = new URL(decodeEntities(href.trim()), baseUrl).href;
    } catch {
      continue;
    }
    const classified = classifyWebsite(absolute);
    if (classified && classified.kind !== "own_site" && classified.kind !== "map" && classified.kind !== "unknown") {
      found.set(classified.url, classified);
    }
  }
  return [...found.values()];
};

// «© 2019 Café Atlas»: kept word for word, so the lead can quote it
export const findCopyrightExcerpt = (text: string, maxChars: number) => {
  const match = /(?:©|&copy;|copyright)\s*(?:\d{4}\s*[-–]\s*)?(\d{4})/i.exec(text);
  if (!match) return null;
  const start = Math.max(0, match.index - 20);
  return { excerpt: text.slice(start, start + Math.min(maxChars, 120)).trim(), highlight: match[0] };
};

// the copyright year the model reads must appear in the page text, or it is dropped
export const verifiedYear = (year: number, text: string) => (year >= 1990 && text.includes(String(year)) ? year : null);
