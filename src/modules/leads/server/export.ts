import "server-only";

import type { SQL } from "drizzle-orm";
import { createFormatter, createTranslator } from "next-intl";

import { APP_TIME_ZONE } from "@/constants";
import { db } from "@/database";
import { formats } from "@/i18n/formats";
import { placeLabel } from "@/lib/morocco-cities";
import messages from "@/messages/fr.json";
import { getNeedSignal } from "@/modules/icps/lib/describe-icp-query";
import type { NeedSignalKey } from "@/modules/icps/constants";

import { EXPORT_MAX, LEAD_STATUS_LABEL_KEYS } from "../constants";
import { toCsv } from "../lib/csv";
import { compareSignals } from "../lib/signal-grade";
import type { SocialLink } from "../schemas";

// what the file needs, the procedure reads it scoped by its where
export const exportRows = (where: SQL, orderBy: SQL[]) =>
  db.query.leads.findMany({
    where,
    orderBy,
    limit: EXPORT_MAX,
    columns: {
      companyName: true,
      category: true,
      address: true,
      neighbourhood: true,
      locality: true,
      cityKey: true,
      phones: true,
      emails: true,
      website: true,
      socialLinks: true,
      score: true,
      fitScore: true,
      needScore: true,
      status: true,
      source: true,
      createdAt: true,
    },
    with: {
      signals: { columns: { kind: true, points: true, params: true } },
      icp: { columns: { name: true } },
      search: { columns: { icpSnapshot: true, createdAt: true } },
    },
  });

export type ExportLead = Awaited<ReturnType<typeof exportRows>>[number];

const t = createTranslator({ locale: "fr", messages });
const format = createFormatter({ locale: "fr", timeZone: APP_TIME_ZONE, formats });

const firstOf = (links: readonly SocialLink[], kind: SocialLink["kind"]) => links.find((link) => link.kind === kind)?.url ?? "";

const placeText = (lead: Pick<ExportLead, "neighbourhood" | "locality" | "cityKey">) => {
  const label = placeLabel(lead);
  if (!label) return "";
  // the city key's French name, never Overture's raw locality (often Arabic)
  return label.kind === "city" ? t(label.labelKey as Parameters<typeof t>[0]) : label.text;
};

const cityText = (cityKey: string | null) => {
  const label = cityKey ? placeLabel({ neighbourhood: null, locality: null, cityKey }) : null;
  return label?.kind === "city" ? t(label.labelKey as Parameters<typeof t>[0]) : "";
};

const signalLabel = (kind: NeedSignalKey) => {
  const signal = getNeedSignal(kind);
  return signal ? t(signal.labelKey) : kind;
};

export const exportColumns = () => [
  t("leads.export.columns.company"),
  t("leads.export.columns.category"),
  t("leads.export.columns.address"),
  t("leads.export.columns.neighbourhood"),
  t("leads.export.columns.city"),
  t("leads.export.columns.phone"),
  t("leads.export.columns.email"),
  t("leads.export.columns.website"),
  t("leads.export.columns.facebook"),
  t("leads.export.columns.instagram"),
  t("leads.export.columns.score"),
  t("leads.export.columns.fit"),
  t("leads.export.columns.need"),
  t("leads.export.columns.signals"),
  t("leads.export.columns.status"),
  t("leads.export.columns.icp"),
  t("leads.export.columns.search"),
  t("leads.export.columns.source"),
  t("leads.export.columns.foundAt"),
];

export const exportRow = (lead: ExportLead) => [
  lead.companyName,
  lead.category ?? "",
  lead.address ?? "",
  placeText(lead),
  cityText(lead.cityKey),
  lead.phones.join(", "),
  lead.emails.join(", "),
  lead.website ?? "",
  firstOf(lead.socialLinks, "facebook"),
  firstOf(lead.socialLinks, "instagram"),
  lead.score,
  lead.fitScore,
  lead.needScore,
  [...lead.signals].sort(compareSignals).map((signal) => signalLabel(signal.kind)).join(" · "),
  t(LEAD_STATUS_LABEL_KEYS[lead.status]),
  lead.icp?.name ?? "",
  lead.search ? t("leads.export.searchName", { name: lead.search.icpSnapshot.name, date: format.dateTime(lead.search.createdAt, "short") }) : "",
  t(`leads.source.${lead.source}`),
  format.dateTime(lead.createdAt, "short"),
];

// the licences ask for the credit wherever their data goes, a file included; invented demo places credit nobody
export const exportFooter = (sources: ReadonlySet<ExportLead["source"]>, demo = false) => demo ? [t("demo.data")] : [
  ...(sources.has("overture") ? [t("leads.export.overtureCredit"), t("leads.export.overtureLicences")] : []),
  ...(sources.has("osm") ? [t("leads.export.osmCredit")] : []),
];

export const buildLeadsCsv = (rows: readonly ExportLead[], now: Date, demo = false) => ({
  filename: `lqit-leads-${format.dateTime(now, { year: "numeric", month: "2-digit", day: "2-digit" }).split("/").reverse().join("-")}.csv`,
  csv: toCsv(exportColumns(), rows.map(exportRow), exportFooter(new Set(rows.map((row) => row.source)), demo)),
  count: rows.length,
});
