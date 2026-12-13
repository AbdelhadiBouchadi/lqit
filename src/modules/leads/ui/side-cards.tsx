"use client";

import { GlobeIcon, MailIcon, MapPinIcon, PhoneIcon, Share2Icon } from "lucide-react";
import Link from "next/link";
import { useFormatter, useNow, useTranslations } from "next-intl";
import type { ReactNode } from "react";

import { DemoDataAttribution } from "@/components/shared/demo-data-attribution";
import { OsmAttribution } from "@/components/shared/osm-attribution";
import { OvertureAttribution } from "@/components/shared/overture-attribution";
import { Card, CardContent, CardFooter, CardHeader, CardTitle } from "@/components/ui/card";
import { icpPath } from "@/modules/icps/constants";
import { searchPath } from "@/modules/lead-searches/constants";

import { LEAD_STATUS_LABEL_KEYS, type LeadStatus, STALE_LISTING_MS } from "../constants";
import { mailtoHref, mapHref, telHref } from "../lib/contact-links";
import type { LeadGetOne } from "../types";
import { ExternalLink } from "./external-link";

const Row = ({ icon, children }: { icon: ReactNode; children: ReactNode }) => (
  <li className="flex min-w-0 items-start gap-3">
    <span className="mt-0.5 shrink-0 text-muted-foreground">{icon}</span>
    <span className="grid min-w-0 gap-0.5">{children}</span>
  </li>
);

const iconClass = "size-4";

export const ContactsCard = ({ lead }: { lead: LeadGetOne }) => {
  const t = useTranslations("leads.contacts");
  // the app's clock, the same on the server and in the browser
  const now = useNow();
  // each value once, marked «from the site» whenever the site shows it, even if the listing has it too
  const contactsOf = (kind: "phone" | "email", listed: readonly string[]) => {
    const onSite = new Set(lead.siteContacts.filter((contact) => contact.kind === kind).map((contact) => contact.value));
    return [...new Set([...listed, ...onSite])].map((value) => ({ value, site: onSite.has(value) }));
  };
  const phones = contactsOf("phone", lead.phones);
  const emails = contactsOf("email", lead.emails);
  const empty = !lead.website && phones.length === 0 && emails.length === 0 && lead.socialLinks.length === 0 && !lead.address;
  const stale = lead.sourceUpdatedAt && now.getTime() - new Date(lead.sourceUpdatedAt).getTime() > STALE_LISTING_MS;
  // an invented business gets text, never a link or a number to dial: someone real may own it
  const fictitious = lead.fictitious;

  return (
    <Card>
      <CardHeader className="border-b">
        <CardTitle>{t("title")}</CardTitle>
      </CardHeader>
      <CardContent>
        {empty ? (
          <p className="text-sm text-muted-foreground">{t("empty")}</p>
        ) : (
          <ul className="grid gap-3 text-sm">
            {lead.website ? (
              <Row icon={<GlobeIcon aria-hidden className={iconClass} />}>
                <ExternalLink href={fictitious ? null : lead.website}>{lead.domain ?? lead.website}</ExternalLink>
              </Row>
            ) : null}
            {phones.map((phone) => {
              const href = fictitious ? null : telHref(phone.value);
              return (
                <Row key={phone.value} icon={<PhoneIcon aria-hidden className={iconClass} />}>
                  {href ? (
                    <a href={href} className="text-primary underline-offset-3 hover:underline">
                      {phone.value}
                    </a>
                  ) : (
                    <span>{phone.value}</span>
                  )}
                  {phone.site ? <span className="text-xs text-muted-foreground">{t("fromSite")}</span> : null}
                </Row>
              );
            })}
            {emails.map((email) => {
              const href = fictitious ? null : mailtoHref(email.value);
              return (
                <Row key={email.value} icon={<MailIcon aria-hidden className={iconClass} />}>
                  {href ? (
                    <a href={href} className="truncate text-primary underline-offset-3 hover:underline">
                      {email.value}
                    </a>
                  ) : (
                    <span className="truncate">{email.value}</span>
                  )}
                  {email.site ? <span className="text-xs text-muted-foreground">{t("fromSite")}</span> : null}
                </Row>
              );
            })}
            {lead.socialLinks.map((link) => (
              <Row key={link.url} icon={<Share2Icon aria-hidden className={iconClass} />}>
                {fictitious ? (
                  <>
                    <span>{t(`socialKinds.${link.kind}`)}</span>
                    <span className="truncate text-xs text-muted-foreground">{link.url.replace(/^https?:\/\/(www\.)?/, "")}</span>
                  </>
                ) : (
                  <ExternalLink href={link.url}>{t(`socialKinds.${link.kind}`)}</ExternalLink>
                )}
              </Row>
            ))}
            {lead.address ? (
              <Row icon={<MapPinIcon aria-hidden className={iconClass} />}>
                <span>{lead.address}</span>
              </Row>
            ) : null}
          </ul>
        )}
      </CardContent>
      <CardFooter className="flex flex-wrap items-center justify-between gap-2 border-t pt-3">
        {fictitious ? <DemoDataAttribution /> : lead.source === "osm" ? <OsmAttribution className="text-xs" /> : <OvertureAttribution />}
        {stale && lead.sourceUpdatedAt ? (
          <span className="text-xs text-muted-foreground">{t("updatedIn", { year: new Date(lead.sourceUpdatedAt).getFullYear() })}</span>
        ) : null}
      </CardFooter>
    </Card>
  );
};

const Line = ({ label, children }: { label: string; children: ReactNode }) => (
  <div className="flex items-baseline justify-between gap-4 text-sm">
    <dt className="text-muted-foreground">{label}</dt>
    <dd className="min-w-0 truncate text-right">{children}</dd>
  </div>
);

export const OriginCard = ({ lead }: { lead: LeadGetOne }) => {
  const t = useTranslations("leads");
  const tDemo = useTranslations("demo");
  const format = useFormatter();
  const map = mapHref(lead);

  return (
    <Card>
      <CardHeader className="border-b">
        <CardTitle>{t("origin.title")}</CardTitle>
      </CardHeader>
      <CardContent>
        {/* minmax(0, 1fr): a long search name truncates instead of widening the card */}
        <dl className="grid grid-cols-[minmax(0,1fr)] gap-2.5">
          <Line label={t("origin.place")}>
            {lead.fictitious ? (
              <span className="text-muted-foreground">{t("origin.fictitious")}</span>
            ) : map ? (
              <ExternalLink href={map} icon>
                {t("origin.map")}
              </ExternalLink>
            ) : (
              <span className="text-muted-foreground">{t("origin.noMap")}</span>
            )}
          </Line>
          <Line label={t("origin.source")}>{lead.fictitious ? tDemo("data") : t(`source.${lead.source}`)}</Line>
          <Line label={t("origin.search")}>
            {lead.search ? (
              <Link href={searchPath(lead.search.id)} className="text-primary underline-offset-3 hover:underline">
                {t("export.searchName", { name: lead.search.name, date: format.dateTime(lead.search.createdAt, { day: "numeric", month: "short" }) })}
              </Link>
            ) : (
              <span className="text-muted-foreground">{t("origin.removed")}</span>
            )}
          </Line>
          <Line label={t("origin.icp")}>
            {lead.icp ? (
              <Link href={icpPath(lead.icp.id)} className="text-primary underline-offset-3 hover:underline">
                {lead.icp.name}
              </Link>
            ) : (
              <span className="text-muted-foreground">{t("origin.removed")}</span>
            )}
          </Line>
        </dl>
      </CardContent>
    </Card>
  );
};

const isStatus = (value: unknown): value is LeadStatus => typeof value === "string" && value in LEAD_STATUS_LABEL_KEYS;

export const HistoryCard = ({ lead }: { lead: LeadGetOne }) => {
  const t = useTranslations();
  const format = useFormatter();

  const describe = (event: LeadGetOne["events"][number]) => {
    switch (event.type) {
      case "found":
        return lead.search ? t("leads.history.found", { name: lead.search.name }) : t("leads.history.foundUnknown");
      case "status_changed":
        return isStatus(event.fromStatus) && isStatus(event.toStatus)
          ? t("leads.history.statusChanged", { from: t(LEAD_STATUS_LABEL_KEYS[event.fromStatus]), to: t(LEAD_STATUS_LABEL_KEYS[event.toStatus]) })
          : null;
      case "draft_created":
        return t("leads.history.draftCreated", { channel: String(event.params.channel ?? "email"), language: String(event.params.language ?? "fr") });
      case "deep_search_done":
        return t("leads.history.deepSearchDone", { scoreBefore: Number(event.params.scoreBefore ?? 0), scoreAfter: Number(event.params.scoreAfter ?? 0) });
    }
  };

  return (
    <Card>
      <CardHeader className="border-b">
        <CardTitle>{t("leads.history.title")}</CardTitle>
      </CardHeader>
      <CardContent>
        <ol className="grid gap-3">
          {lead.events.map((event) => {
            const text = describe(event);
            if (!text) return null;
            return (
              <li key={event.id} className="grid gap-0.5 border-l-2 pl-3 text-sm">
                <span>{text}</span>
                <time dateTime={new Date(event.createdAt).toISOString()} className="text-xs text-muted-foreground">
                  {format.dateTime(event.createdAt, { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" })}
                </time>
              </li>
            );
          })}
        </ol>
      </CardContent>
    </Card>
  );
};
