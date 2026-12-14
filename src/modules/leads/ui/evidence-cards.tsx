"use client";

import { CheckIcon, FileTextIcon, GaugeIcon, XIcon } from "lucide-react";
import { useFormatter, useTranslations } from "next-intl";
import type { ReactNode } from "react";

import { SIGNAL_ICONS } from "@/components/shared/signal-badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { cn } from "@/lib/utils";
import { type NeedSignalKey } from "@/modules/icps/constants";
import { getNeedSignal } from "@/modules/icps/lib/describe-icp-query";

import { useSignalSummary } from "../hooks/use-lead-labels";
import { splitHighlight } from "../lib/contact-links";
import { signalPointsState, slowSeconds } from "../lib/signal-grade";
import type { LeadGetOne, LeadSignal } from "../types";
import { DeepEvidenceCards } from "./deep-evidence";
import { ExternalLink } from "./external-link";

const SITE_CHECK_KINDS: readonly NeedSignalKey[] = ["website_broken", "website_slow", "website_no_https"];

const PointsBadge = ({ signal, all }: { signal: LeadSignal; all: readonly LeadSignal[] }) => {
  const t = useTranslations("leads.evidence");
  const state = signalPointsState(signal, all);
  if (state.kind === "points") {
    return <span className="rounded-sm bg-primary/10 px-1.5 py-0.5 font-mono text-[13px] font-medium text-primary tabular-nums">{t("points", { points: state.points })}</span>;
  }
  return (
    <span title={t(`pointsHint.${state.kind}`)} className="rounded-sm bg-muted px-1.5 py-0.5 text-xs text-muted-foreground">
      {t(state.kind)}
    </span>
  );
};

const EvidenceCard = ({ icon, title, meta, badge, children }: { icon: ReactNode; title: string; meta?: ReactNode; badge?: ReactNode; children?: ReactNode }) => (
  <Card size="sm">
    <CardHeader className="flex flex-row flex-wrap items-center gap-x-3 gap-y-1">
      <CardTitle className="flex min-w-0 flex-1 items-center gap-2 text-sm">
        {icon}
        <span className="truncate">{title}</span>
      </CardTitle>
      {meta ? <span className="text-[13px] text-muted-foreground">{meta}</span> : null}
      {badge}
    </CardHeader>
    {children ? <CardContent className="grid gap-3">{children}</CardContent> : null}
  </Card>
);

const useSignalLabel = () => {
  const t = useTranslations();
  return (kind: NeedSignalKey) => {
    const found = getNeedSignal(kind);
    return found ? t(found.labelKey) : kind;
  };
};

const useSourceMeta = () => {
  const t = useTranslations("leads.evidence");
  const format = useFormatter();
  return (signal: LeadSignal) =>
    t("sourceAt", { source: t(`sources.${signal.sourceKind}`), date: format.dateTime(signal.detectedAt, { day: "numeric", month: "short" }) });
};

const Cell = ({ label, ok, children }: { label: string; ok: boolean | null; children: ReactNode }) => (
  <div className="grid gap-1 rounded-md border px-3 py-2">
    <span className="text-xs text-muted-foreground">{label}</span>
    <span
      className={cn(
        "flex items-center gap-1.5 text-sm font-medium",
        ok === true && "text-success",
        ok === false && "text-destructive",
      )}
    >
      {ok === true ? <CheckIcon aria-hidden className="size-3.5" /> : null}
      {ok === false ? <XIcon aria-hidden className="size-3.5" /> : null}
      {children}
    </span>
  </div>
);

const SiteCheckCard = ({ lead }: { lead: LeadGetOne }) => {
  const t = useTranslations("leads.evidence");
  const signalLabel = useSignalLabel();
  const sourceMeta = useSourceMeta();
  // the quick search's checks only: a broken page the deep search found is its own card, not a down home page
  const site = lead.signals.filter((signal) => SITE_CHECK_KINDS.includes(signal.kind) && signal.sourceKind !== "deep_search");
  const broken = site.find((signal) => signal.kind === "website_broken");
  const slow = site.find((signal) => signal.kind === "website_slow");
  const noHttps = site.find((signal) => signal.kind === "website_no_https");
  const points = site.reduce((sum, signal) => sum + signal.points, 0);
  const seconds = slow ? slowSeconds(slow.params) : null;
  const status = broken && typeof broken.params.status === "number" ? broken.params.status : null;
  const first = site[0];
  if (!lead.website || !first) return null;

  return (
    <EvidenceCard
      icon={<GaugeIcon aria-hidden className="size-4 text-primary" />}
      title={t("siteCheck.title")}
      meta={sourceMeta(first)}
      badge={
        points > 0 ? (
          <span className="rounded-sm bg-primary/10 px-1.5 py-0.5 font-mono text-[13px] font-medium text-primary tabular-nums">{t("points", { points })}</span>
        ) : (
          <PointsBadge signal={first} all={lead.signals} />
        )
      }
    >
      <div className="grid grid-cols-2 gap-2 md:grid-cols-4">
        <Cell label={t("siteCheck.response")} ok={!broken}>
          {broken ? (status ? t("siteCheck.responseError", { status }) : t("siteCheck.responseDown")) : t("siteCheck.responseOk")}
        </Cell>
        {/* a site that didn't answer was never checked for these: no signal there is not a pass */}
        <Cell label={t("siteCheck.https")} ok={noHttps ? false : broken ? null : true}>
          {noHttps ? t("siteCheck.httpsNo") : broken ? t("siteCheck.unchecked") : t("siteCheck.httpsYes")}
        </Cell>
        <Cell label={t("siteCheck.mobile")} ok={slow ? false : broken ? null : true}>
          {seconds !== null ? t("siteCheck.mobileValue", { seconds }) : broken ? t("siteCheck.unchecked") : t("siteCheck.mobileFast")}
        </Cell>
        <Cell label={t("siteCheck.domain")} ok={null}>
          <span className="truncate">{lead.domain}</span>
        </Cell>
      </div>
      <p className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[13px] text-muted-foreground">
        {site.map((signal) => (
          <span key={signal.id} className="inline-flex items-center gap-1.5">
            {signalLabel(signal.kind)}
            <PointsBadge signal={signal} all={lead.signals} />
          </span>
        ))}
        <span>{t("siteCheck.hint")}</span>
      </p>
    </EvidenceCard>
  );
};

const SocialCard = ({ lead, signal }: { lead: LeadGetOne; signal: LeadSignal }) => {
  const t = useTranslations("leads");
  const summary = useSignalSummary();
  const sourceMeta = useSourceMeta();
  const Icon = SIGNAL_ICONS.share;
  return (
    <EvidenceCard
      icon={<Icon aria-hidden className="size-4 text-primary" />}
      title={t("evidence.social.title")}
      meta={sourceMeta(signal)}
      badge={<PointsBadge signal={signal} all={lead.signals} />}
    >
      {summary(signal) ? <p className="text-sm">{summary(signal)}</p> : null}
      {lead.socialLinks.length ? (
        <ul className="grid gap-1 text-sm">
          {lead.socialLinks.map((link) => (
            <li key={link.url} className="flex items-center gap-2">
              <span className="w-28 shrink-0 text-muted-foreground">{t(`contacts.socialKinds.${link.kind}`)}</span>
              <ExternalLink href={lead.fictitious ? null : link.url} icon>
                {link.url.replace(/^https?:\/\/(www\.)?/, "")}
              </ExternalLink>
            </li>
          ))}
        </ul>
      ) : null}
    </EvidenceCard>
  );
};

const SimpleSignalCard = ({ lead, signal }: { lead: LeadGetOne; signal: LeadSignal }) => {
  const signalLabel = useSignalLabel();
  const summary = useSignalSummary();
  const sourceMeta = useSourceMeta();
  const found = getNeedSignal(signal.kind);
  const Icon = found ? SIGNAL_ICONS[found.icon] : FileTextIcon;
  const text = summary(signal);
  return (
    <EvidenceCard
      icon={<Icon aria-hidden className="size-4 text-primary" />}
      title={signalLabel(signal.kind)}
      meta={sourceMeta(signal)}
      badge={<PointsBadge signal={signal} all={lead.signals} />}
    >
      {text ? <p className="text-sm">{text}</p> : null}
    </EvidenceCard>
  );
};

// an invented business's pages are quoted as text, never linked: someone real may own the address
const SitePagesCard = ({ evidence: all, fictitious }: { evidence: LeadGetOne["evidence"]; fictitious: boolean }) => {
  const t = useTranslations("leads.evidence.sitePages");
  const format = useFormatter();
  // the deep search's evidence has its own cards, with the finding as title
  const evidence = all.filter((item) => !item.deepAnalysisId);
  if (evidence.length === 0) return null;
  return (
    <EvidenceCard icon={<FileTextIcon aria-hidden className="size-4 text-primary" />} title={t("title")}>
      {evidence.map((item) => (
        <figure key={item.id} className="grid gap-1.5">
          <figcaption className="flex flex-wrap items-center gap-x-2 text-[13px] text-muted-foreground">
            <ExternalLink href={fictitious ? null : item.url} icon className="max-w-80">
              {item.url.replace(/^https?:\/\/(www\.)?/, "")}
            </ExternalLink>
            <span>{t("readOn", { date: format.dateTime(item.fetchedAt, { day: "numeric", month: "short", year: "numeric" }) })}</span>
          </figcaption>
          <blockquote className="border-l-2 border-primary pl-3 text-sm leading-relaxed">
            {splitHighlight(item.excerpt, item.highlight).map((part, index) =>
              part.marked ? (
                <mark key={index} className="rounded-xs bg-found/70 px-0.5 text-foreground">
                  {part.text}
                </mark>
              ) : (
                <span key={index}>{part.text}</span>
              ),
            )}
          </blockquote>
        </figure>
      ))}
    </EvidenceCard>
  );
};

// site check and social page first: they carry most of the points and read at a glance on a phone
export const EvidenceSection = ({ lead }: { lead: LeadGetOne }) => {
  const t = useTranslations("leads.evidence");
  const social = lead.signals.filter((signal) => signal.kind === "social_only");
  const others = lead.signals.filter((signal) => signal.kind === "website_missing");

  return (
    <section aria-labelledby="lead-evidence" className="grid gap-3">
      <h2 id="lead-evidence" className="flex flex-wrap items-baseline gap-x-2">
        <span className="text-base font-semibold">{t("title")}</span>
        <span className="text-[13px] text-muted-foreground">{t("summary", { count: lead.signals.length, need: lead.needScore })}</span>
      </h2>
      {lead.signals.length === 0 && lead.evidence.length === 0 ? <p className="text-sm text-muted-foreground">{t("empty")}</p> : null}
      <DeepEvidenceCards lead={lead} />
      <SiteCheckCard lead={lead} />
      {social.map((signal) => (
        <SocialCard key={signal.id} lead={lead} signal={signal} />
      ))}
      {others.map((signal) => (
        <SimpleSignalCard key={signal.id} lead={lead} signal={signal} />
      ))}
      {!lead.website
        ? lead.signals
            .filter((signal) => SITE_CHECK_KINDS.includes(signal.kind))
            .map((signal) => <SimpleSignalCard key={signal.id} lead={lead} signal={signal} />)
        : null}
      <SitePagesCard evidence={lead.evidence} fictitious={lead.fictitious} />
    </section>
  );
};
