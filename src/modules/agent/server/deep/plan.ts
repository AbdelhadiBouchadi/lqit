import type { SocialLink } from "@/modules/leads/schemas";

import { classifyWebsite, withProtocol } from "../lib/classify-website";
import { DUCKDUCKGO_HOST, socialPageOf } from "./allow-list";

export interface PlanLead {
  companyName: string;
  website: string | null;
  domain: string | null;
  socialLinks: readonly SocialLink[];
  // «Casablanca», for the one social search
  city: string | null;
}

export type PlanStep =
  // https first, as the quick search checks it; http only if the browser can't load https at all
  | { phase: "site"; action: "open_home"; url: string; fallbackUrl: string }
  | { phase: "site"; action: "follow_links" }
  | { phase: "contact"; action: "contact_paths" }
  | { phase: "social"; action: "open_social"; url: string }
  | { phase: "social"; action: "search_social"; query: string; url: string }
  | { phase: "bilan"; action: "summarize" };

export type PlanPhase = PlanStep["phase"];

// built by our code, never by the model: «<nom> <ville> facebook OR instagram»
export const socialQuery = (lead: Pick<PlanLead, "companyName" | "city">) =>
  [lead.companyName.replace(/["']/g, " ").trim(), lead.city?.trim(), "facebook OR instagram"].filter(Boolean).join(" ").replace(/\s+/g, " ");

export const duckDuckGoUrl = (query: string) => `https://${DUCKDUCKGO_HOST}/html/?q=${encodeURIComponent(query)}`;

export const homeUrlOf = (lead: Pick<PlanLead, "website" | "domain">) => {
  if (!lead.website || !lead.domain) return null;
  const classified = classifyWebsite(lead.website);
  return classified?.kind === "own_site" ? classified.url : null;
};

// the stored social link first (Overture or the site), else one search
export const firstSocialPage = (links: readonly SocialLink[]) => {
  for (const link of links) {
    if (link.kind !== "facebook" && link.kind !== "instagram") continue;
    const page = socialPageOf(link.url);
    if (page) return page.url;
  }
  return null;
};

export const buildPlan = (lead: PlanLead): PlanStep[] => {
  const steps: PlanStep[] = [];
  const home = homeUrlOf(lead);
  if (home) {
    steps.push(
      { phase: "site", action: "open_home", url: withProtocol(home, "https:"), fallbackUrl: withProtocol(home, "http:") },
      { phase: "site", action: "follow_links" },
    );
  }
  steps.push({ phase: "contact", action: "contact_paths" });
  const social = firstSocialPage(lead.socialLinks);
  if (social) steps.push({ phase: "social", action: "open_social", url: social });
  else {
    const query = socialQuery(lead);
    steps.push({ phase: "social", action: "search_social", query, url: duckDuckGoUrl(query) });
  }
  steps.push({ phase: "bilan", action: "summarize" });
  return steps;
};
