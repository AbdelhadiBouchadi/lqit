"use client";

import { useSuspenseQuery } from "@tanstack/react-query";
import { AppWindowIcon, GlobeIcon, MapPinIcon, MoreHorizontalIcon, PencilIcon, SearchXIcon, TagIcon } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";

import { EmptyState } from "@/components/shared/empty-state";
import { ErrorState } from "@/components/shared/error-state";
import { LeadStatusBadge } from "@/components/shared/lead-status-badge";
import { LoadingState } from "@/components/shared/loading-state";
import { QueryBoundary } from "@/components/shared/query-boundary";
import { ScoreSplit } from "@/components/shared/score-split";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { useConfirm } from "@/hooks/use-confirm";
import { useDraftParams } from "@/modules/outreach/hooks/use-draft-params";
import { ContactPanel } from "@/modules/outreach/ui/contact-panel";
import { DraftsSheet } from "@/modules/outreach/ui/drafts-sheet";
import { useTRPC } from "@/trpc/client";

import { LEADS_PATH, leadsPath } from "../../constants";
import { useRemoveLead } from "../../hooks/use-lead-mutations";
import { usePlaceText } from "../../hooks/use-lead-labels";
import { useLeadsFilters } from "../../hooks/use-leads-filters";
import { filtersOf } from "../../lib/filter-state";
import { serializeLeadsFilters } from "../../params";
import { DeepSearchPanel } from "../deep-search-panel";
import { EvidenceSection } from "../evidence-cards";
import { ExternalLink } from "../external-link";
import { ContactsCard, HistoryCard, OriginCard } from "../side-cards";
import { StatusSelect } from "../status-select";
import { WhyCard } from "../why-card";

export const LeadNotFound = () => {
  const t = useTranslations("leads.detail");
  return (
    <EmptyState
      icon={SearchXIcon}
      title={t("notFoundTitle")}
      description={t("notFoundDescription")}
      action={
        <Button variant="outline" nativeButton={false} render={<Link href={LEADS_PATH} />}>
          {t("backToList")}
        </Button>
      }
    />
  );
};

const LeadIdView = ({ leadId }: { leadId: string }) => {
  const t = useTranslations("leads");
  const trpc = useTRPC();
  const router = useRouter();
  const { data: lead } = useSuspenseQuery(trpc.leads.getOne.queryOptions({ id: leadId }));
  const [urlFilters] = useLeadsFilters();
  const [, setDraftParams] = useDraftParams();
  const placeText = usePlaceText();
  const remove = useRemoveLead();
  const [ConfirmDialog, confirm] = useConfirm({
    title: "",
    description: t("confirm.removeDescription"),
    confirmLabel: t("confirm.remove"),
    cancelLabel: t("confirm.keep"),
    variant: "destructive",
  });

  if (!lead) return <LeadNotFound />;

  const place = placeText(lead);
  const backTo = leadsPath(serializeLeadsFilters(filtersOf(urlFilters)));

  const onRemove = async () => {
    if (!(await confirm({ title: t("confirm.removeTitle", { name: lead.companyName }) }))) return;
    remove.mutate({ id: lead.id }, { onSuccess: () => router.push(backTo) });
  };

  return (
    <div className="grid gap-6">
      <header className="flex flex-wrap items-start justify-between gap-4">
        <div className="grid min-w-0 gap-2">
          <div className="flex flex-wrap items-center gap-2.5">
            <h1 className="text-2xl font-semibold tracking-tight md:text-[28px]">{lead.companyName}</h1>
            <LeadStatusBadge status={lead.status} className="max-md:hidden" />
            {lead.lastAnalysis && lead.lastAnalysis.pagesVisited > 0 && ["done", "expired", "canceled"].includes(lead.lastAnalysis.status) ? (
              <Badge variant="outline">
                <AppWindowIcon aria-hidden className="text-primary" />
                {t("deep.badge")}
              </Badge>
            ) : null}
          </div>
          <p className="flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-muted-foreground">
            <span className="flex min-w-0 items-center gap-1.5">
              <GlobeIcon aria-hidden className="size-4 shrink-0" />
              {lead.website ? <ExternalLink href={lead.website}>{lead.domain ?? lead.website}</ExternalLink> : <span className="italic">{t("detail.noSite")}</span>}
            </span>
            {place ? (
              <span className="flex items-center gap-1.5">
                <MapPinIcon aria-hidden className="size-4 shrink-0" />
                {place}
              </span>
            ) : null}
            {lead.category ? (
              <span className="flex items-center gap-1.5 max-md:hidden">
                <TagIcon aria-hidden className="size-4 shrink-0" />
                {lead.category}
              </span>
            ) : null}
          </p>
          <ScoreSplit score={lead.score} fit={lead.fitScore} need={lead.needScore} className="md:hidden" />
        </div>
        <div className="flex w-full items-center gap-2 md:w-auto">
          <StatusSelect leadId={lead.id} companyName={lead.companyName} status={lead.status} variant="button" className="max-md:flex-1" />
          <Button className="flex-1 md:hidden" onClick={() => void setDraftParams({ draftChannel: "email" })}>
            <PencilIcon data-icon="inline-start" aria-hidden />
            {t("detail.draft")}
          </Button>
          <DropdownMenu>
            <DropdownMenuTrigger render={<Button variant="outline" size="icon" aria-label={t("detail.more")} />}>
              <MoreHorizontalIcon aria-hidden />
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-48">
              <DropdownMenuItem variant="destructive" onClick={() => void onRemove()} disabled={remove.isPending}>
                {t("detail.remove")}
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      </header>

      <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_340px]">
        <div className="grid gap-6">
          <WhyCard lead={lead} />
          <EvidenceSection lead={lead} />
        </div>
        <aside className="grid gap-4">
          <div className="max-md:hidden">
            <ContactPanel leadId={lead.id} />
          </div>
          <DeepSearchPanel lead={lead} />
          <ContactsCard lead={lead} />
          <OriginCard lead={lead} />
          <HistoryCard lead={lead} />
        </aside>
      </div>

      <DraftsSheet lead={lead} />
      <ConfirmDialog />
    </div>
  );
};

export default LeadIdView;

export const LeadIdViewLoading = () => <LoadingState variant="panel" rows={6} />;

export const LeadIdViewError = ({ onRetry }: { onRetry: () => void }) => {
  const t = useTranslations("leads.detail");
  return <ErrorState title={t("errorTitle")} onRetry={onRetry} />;
};

export const LeadIdSection = ({ leadId }: { leadId: string }) => (
  <QueryBoundary loading={<LeadIdViewLoading />} error={(retry) => <LeadIdViewError onRetry={retry} />}>
    <LeadIdView leadId={leadId} />
  </QueryBoundary>
);
