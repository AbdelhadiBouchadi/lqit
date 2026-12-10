import {
  type NeedSignalKey,
  NEED_SIGNALS,
  SLOW_FETCH_FAIR_MS,
  SLOW_FETCH_MS,
  SLOW_GRADES,
  SLOW_LCP_FAIR_MS,
  SLOW_LCP_MS,
  SOCIAL_GRADES,
  SOCIAL_NETWORKS,
} from "@/modules/icps/constants";
import type { SignalSourceKind, SocialKind } from "@/modules/leads/constants";
import type { SignalParams } from "@/modules/leads/schemas";

import type { SafeFetchFailure } from "./safe-fetch";

export const MIN_SITE_TEXT_CHARS = 120;

const PARKED_PATTERNS = [
  /domain (name )?(is )?for sale/i,
  /buy this domain/i,
  /ce (nom de )?domaine est (à vendre|disponible)/i,
  /this domain (has been|is) (registered|parked)/i,
  /parked (free|domain)/i,
  /domaine (parqué|réservé)/i,
  /under construction/i,
  /en (cours de )?construction/i,
  /site (en|bientôt) (maintenance|disponible)/i,
  /coming soon/i,
  /index of \//i,
  /default (web )?page/i,
  /welcome to nginx/i,
  /it works!/i,
];

export type SiteFailure = SafeFetchFailure | "parked" | "empty";

export interface SiteCheck {
  url: string;
  finalUrl: string | null;
  ok: boolean;
  failure: SiteFailure | null;
  status: number | null;
  // false when the site answers only over http, or redirects to http
  https: boolean;
  elapsedMs: number;
  lcpMs: number | null;
  lcpSource: "pagespeed" | "fetch" | null;
}

export interface DetectedSignal {
  kind: NeedSignalKey;
  // the grade reached; needScore still decides what counts for the profile
  points: number;
  sourceKind: SignalSourceKind;
  params: SignalParams;
  summaryKey: string;
  summaryParams: SignalParams;
  url: string | null;
}

export interface SignalInput {
  ownSite: string | null;
  socials: { kind: SocialKind; url: string }[];
  check: SiteCheck | null;
  // the site was read and every outbound link it has goes to a social page
  siteOnlyLinksSocial?: { kind: SocialKind; url: string } | null;
}

const MAX_POINTS = new Map<NeedSignalKey, number>(NEED_SIGNALS.map((signal) => [signal.key, signal.points]));
const maxPoints = (kind: NeedSignalKey) => MAX_POINTS.get(kind) ?? 0;

type Network = (typeof SOCIAL_NETWORKS)[number];
const isNetwork = (kind: SocialKind): kind is Network => (SOCIAL_NETWORKS as readonly string[]).includes(kind);

// Overture lists the same page under several urls, so networks are counted, not links
export const socialNetworks = (socials: readonly { kind: SocialKind }[]): Network[] =>
  SOCIAL_NETWORKS.filter((network) => socials.some((social) => social.kind === network));

const socialOnlySignal = (socials: readonly { kind: SocialKind; url: string }[]): DetectedSignal | null => {
  if (socials.length === 0) return null;
  const networks = socialNetworks(socials);
  const linkInBio = socials.find((social) => social.kind === "link_in_bio");
  const params = { networks: networks.length, linkInBio: Boolean(linkInBio) };
  if (linkInBio) {
    return { kind: "social_only", points: SOCIAL_GRADES.linkInBio, sourceKind: "places", params, summaryKey: "signals.summary.socialOnlyLinkInBio", summaryParams: {}, url: linkInBio.url };
  }
  const [first, second] = networks;
  const firstUrl = socials.find((social) => social.kind === first)?.url ?? socials[0]?.url ?? null;
  if (first && second) {
    return {
      kind: "social_only",
      points: SOCIAL_GRADES.several,
      sourceKind: "places",
      params,
      summaryKey: "signals.summary.socialOnlyMany",
      summaryParams: { first, second, more: networks.length - 2 },
      url: firstUrl,
    };
  }
  // a link we can't name (YouTube, X…) still shows a presence off the web, so it counts as one network
  const kind = first ?? socials.find((social) => !isNetwork(social.kind))?.kind ?? "other";
  return { kind: "social_only", points: SOCIAL_GRADES.one, sourceKind: "places", params, summaryKey: "signals.summary.socialOnly", summaryParams: { kind }, url: firstUrl };
};

export const slowGrade = (ms: number, source: "pagespeed" | "fetch") => {
  const [poor, fair] = source === "pagespeed" ? [SLOW_LCP_MS, SLOW_LCP_FAIR_MS] : [SLOW_FETCH_MS, SLOW_FETCH_FAIR_MS];
  if (ms > poor) return { band: "poor", points: SLOW_GRADES.poor } as const;
  if (ms > fair) return { band: "fair", points: SLOW_GRADES.fair } as const;
  return null;
};

export const isParkedOrEmpty = (text: string): "parked" | "empty" | null => {
  const trimmed = text.trim();
  if (PARKED_PATTERNS.some((pattern) => pattern.test(trimmed.slice(0, 2000)))) return "parked";
  if (trimmed.length < MIN_SITE_TEXT_CHARS) return "empty";
  return null;
};

const seconds = (ms: number) => Math.round(ms / 100) / 10;

const brokenSummary = (check: SiteCheck): Pick<DetectedSignal, "summaryKey" | "summaryParams"> => {
  switch (check.failure) {
    case "httpError":
      return { summaryKey: "signals.summary.websiteBrokenHttp", summaryParams: { status: check.status ?? 0 } };
    case "timeout":
      return { summaryKey: "signals.summary.websiteBrokenTimeout", summaryParams: {} };
    case "parked":
      return { summaryKey: "signals.summary.websiteBrokenParked", summaryParams: {} };
    case "empty":
      return { summaryKey: "signals.summary.websiteBrokenEmpty", summaryParams: {} };
    default:
      return { summaryKey: "signals.summary.websiteBrokenUnreachable", summaryParams: {} };
  }
};

// failures that say nothing about the site: a robots refusal or our own guard
const NOT_THE_SITES_FAULT = new Set<SiteFailure>(["robotsBlocked", "blocked", "tooLarge", "notHtml"]);

export const detectSignals = ({ ownSite, socials, check, siteOnlyLinksSocial }: SignalInput): DetectedSignal[] => {
  const signals: DetectedSignal[] = [];

  if (!ownSite) {
    signals.push({
      kind: "website_missing",
      points: maxPoints("website_missing"),
      sourceKind: "places",
      params: { socials: socials.length },
      summaryKey: "signals.summary.websiteMissing",
      summaryParams: {},
      url: null,
    });
    const social = socialOnlySignal(socials);
    if (social) signals.push(social);
    return signals;
  }

  if (!check) return signals;

  if (!check.ok && check.failure && !NOT_THE_SITES_FAULT.has(check.failure)) {
    signals.push({
      kind: "website_broken",
      points: maxPoints("website_broken"),
      sourceKind: "website",
      params: { failure: check.failure, status: check.status },
      ...brokenSummary(check),
      url: check.url,
    });
  }

  if (!check.https) {
    signals.push({
      kind: "website_no_https",
      points: maxPoints("website_no_https"),
      sourceKind: "website",
      params: {},
      summaryKey: "signals.summary.websiteNoHttps",
      summaryParams: {},
      url: check.finalUrl ?? check.url,
    });
  }

  if (check.ok && check.lcpMs !== null && check.lcpSource !== null) {
    const grade = slowGrade(check.lcpMs, check.lcpSource);
    if (grade) {
      const fromPsi = check.lcpSource === "pagespeed";
      signals.push({
        kind: "website_slow",
        points: grade.points,
        sourceKind: fromPsi ? "pagespeed" : "website",
        params: { ms: check.lcpMs, source: check.lcpSource, band: grade.band },
        summaryKey: fromPsi ? "signals.summary.websiteSlowPsi" : "signals.summary.websiteSlowFetch",
        summaryParams: { seconds: seconds(check.lcpMs) },
        url: check.finalUrl ?? check.url,
      });
    }
  }

  // a site that is only a signpost to a social page is as weak as a link-in-bio page
  if (siteOnlyLinksSocial) {
    signals.push({
      kind: "social_only",
      points: SOCIAL_GRADES.linkInBio,
      sourceKind: "website",
      params: { networks: socialNetworks(socials).length, linkInBio: false, siteOnly: true },
      summaryKey: "signals.summary.socialOnlyFromSite",
      summaryParams: { kind: siteOnlyLinksSocial.kind },
      url: siteOnlyLinksSocial.url,
    });
  }

  return signals;
};

// the strongest signal leads the row on the live list, wanted or not
export const topSignal = (signals: readonly { kind: NeedSignalKey; points: number }[]): NeedSignalKey | null =>
  signals.reduce<{ kind: NeedSignalKey; points: number } | null>((best, signal) => (best === null || signal.points > best.points ? signal : best), null)
    ?.kind ?? null;
