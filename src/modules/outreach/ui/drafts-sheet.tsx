"use client";

import { useQueryClient, useSuspenseQuery } from "@tanstack/react-query";
import { CopyIcon, MailIcon, MessageSquareIcon, PencilIcon, PhoneIcon, RefreshCwIcon, XIcon } from "lucide-react";
import { useTranslations } from "next-intl";
import { type ReactNode, Suspense, useEffect, useId, useRef, useState } from "react";

import { DemoLock } from "@/components/shared/demo-lock";
import { SignalBadge } from "@/components/shared/signal-badge";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Drawer, DrawerContent, DrawerDescription, DrawerHeader, DrawerTitle } from "@/components/ui/drawer";
import { Sheet, SheetClose, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { Skeleton } from "@/components/ui/skeleton";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Textarea } from "@/components/ui/textarea";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { useIsMobile } from "@/hooks/use-mobile";
import { cn } from "@/lib/utils";
import { useIsDemo } from "@/modules/dashboard/hooks/use-is-demo";
import type { NeedSignalKey } from "@/modules/icps/constants";
import type { LeadStatus } from "@/modules/leads/constants";
import { useTRPC } from "@/trpc/client";

import {
  CALL_STEP_LABEL_KEYS,
  CHANNEL_LABEL_KEYS,
  type DraftChannel,
  DRAFT_CHANNELS,
  DRAFT_LANGUAGES,
  DRAFT_LIMITS,
  DRAFT_POLL_MS,
  type DraftLanguage,
} from "../constants";
import { useCopyDraft, useStartDraft, useUpdateDraft } from "../hooks/use-draft-mutations";
import { useDraftParams } from "../hooks/use-draft-params";
import type { CallStep } from "../schemas";
import type { OutreachDraft } from "../types";

export interface DraftsLead {
  id: string;
  companyName: string;
  status: LeadStatus;
  signals: readonly { id: string; kind: NeedSignalKey }[];
}

const CHANNEL_ICONS = { email: MailIcon, whatsapp: MessageSquareIcon, call: PhoneIcon } as const satisfies Record<DraftChannel, unknown>;

const isChannel = (value: unknown): value is DraftChannel => DRAFT_CHANNELS.includes(value as DraftChannel);
const isLanguage = (value: unknown): value is DraftLanguage => DRAFT_LANGUAGES.includes(value as DraftLanguage);

// controlled by the draft's local values, so «Copier» and the next save always see what the screen shows
const EditableText = ({
  value,
  onChange,
  onBlur,
  maxLength,
  label,
  className,
}: {
  value: string;
  onChange: (next: string) => void;
  onBlur: () => void;
  maxLength: number;
  label: string;
  className?: string;
}) => (
  <Textarea
    aria-label={label}
    value={value}
    maxLength={maxLength}
    onChange={(event) => onChange(event.target.value)}
    onBlur={onBlur}
    className={cn("field-sizing-content min-h-0 resize-none", className)}
  />
);

type DraftValues = { subject: string; body: string; steps: CallStep[] };

const draftText = (channel: DraftChannel, values: DraftValues, stepLabel: (kind: CallStep["kind"]) => string) => {
  if (channel === "email") return [values.subject.trim(), values.body.trim()].filter(Boolean).join("\n\n");
  if (channel === "whatsapp") return values.body.trim();
  return values.steps.map((step, index) => `${index + 1}. ${stepLabel(step.kind)}\n${step.line}`).join("\n\n");
};

const DraftFooter = ({
  request,
  capReached,
  cap,
  onCopy,
}: {
  request: () => void;
  capReached: boolean;
  cap: number;
  onCopy?: () => void;
}) => {
  const t = useTranslations("outreach.sheet");
  const isDemo = useIsDemo();
  return (
    <div className="flex items-center gap-3 border-t pt-4">
      <DemoLock locked={isDemo}>
        <Button variant="outline" onClick={request} disabled={isDemo || capReached}>
          <RefreshCwIcon data-icon="inline-start" aria-hidden />
          {t("regenerate")}
        </Button>
      </DemoLock>
      {isDemo ? null : <span className="text-[13px] text-muted-foreground">{capReached ? t("capReached", { cap }) : t("cost")}</span>}
      {onCopy ? (
        <Button className="ml-auto" onClick={onCopy}>
          <CopyIcon data-icon="inline-start" aria-hidden />
          {t("copy")}
        </Button>
      ) : null}
    </div>
  );
};

// the fields own their text from mount: a save or a poll never rewrites what the user is typing
const ReadyDraft = ({
  draft,
  lead,
  request,
  capReached,
  cap,
}: {
  draft: OutreachDraft;
  lead: DraftsLead;
  request: () => void;
  capReached: boolean;
  cap: number;
}) => {
  const t = useTranslations();
  const update = useUpdateDraft(draft.id);
  const copy = useCopyDraft({ leadId: lead.id, status: lead.status });
  const [values, setValues] = useState<DraftValues>(() => ({ subject: draft.subject ?? "", body: draft.body ?? "", steps: draft.steps ?? [] }));
  const saved = useRef(values);
  const used = draft.signalIds.flatMap((id) => lead.signals.find((signal) => signal.id === id) ?? []);

  const save = (field: keyof DraftValues) => {
    const next = values[field];
    const before = saved.current[field];
    const changed = typeof next === "string" ? next.trim() !== (before as string).trim() : JSON.stringify(next) !== JSON.stringify(before);
    if (!changed) return;
    saved.current = { ...saved.current, [field]: next };
    update.mutate(
      { id: draft.id, [field]: next },
      // the next blur tries again
      { onError: () => (saved.current = { ...saved.current, [field]: before }) },
    );
  };

  const setStep = (index: number, line: string) =>
    setValues((current) => ({ ...current, steps: current.steps.map((step, other) => (other === index ? { ...step, line } : step)) }));

  return (
    <>
      <div className="min-h-0 flex-1 overflow-y-auto">
        <div className="grid gap-4">
          {draft.channel === "email" ? (
            <div className="grid gap-3 rounded-lg border p-4">
              <div className="grid gap-1">
                <span className="text-xs font-medium text-muted-foreground">{t("outreach.sheet.subject")}</span>
                <EditableText
                  label={t("outreach.sheet.subject")}
                  value={values.subject}
                  maxLength={DRAFT_LIMITS.subject}
                  onChange={(subject) => setValues((current) => ({ ...current, subject }))}
                  onBlur={() => save("subject")}
                  className="font-medium"
                />
              </div>
              <EditableText
                label={t("outreach.sheet.body")}
                value={values.body}
                maxLength={DRAFT_LIMITS.body}
                onChange={(body) => setValues((current) => ({ ...current, body }))}
                onBlur={() => save("body")}
                className="leading-relaxed"
              />
            </div>
          ) : null}

          {draft.channel === "whatsapp" ? (
            <div className="rounded-lg bg-muted p-4">
              <EditableText
                label={t("outreach.sheet.body")}
                value={values.body}
                maxLength={DRAFT_LIMITS.body}
                onChange={(body) => setValues((current) => ({ ...current, body }))}
                onBlur={() => save("body")}
                className="ml-auto max-w-[92%] rounded-lg rounded-tr-sm border-0 bg-emerald-100 leading-relaxed text-emerald-950 shadow-xs dark:bg-emerald-900 dark:text-emerald-50"
              />
            </div>
          ) : null}

          {draft.channel === "call" ? (
            <ol className="grid list-decimal gap-3 rounded-lg border py-4 pr-4 pl-9">
              {values.steps.map((step, index) => (
                <li key={step.kind} className="grid gap-1 marker:text-muted-foreground">
                  <span className="text-[13px] font-medium text-muted-foreground">{t(CALL_STEP_LABEL_KEYS[step.kind])}</span>
                  <EditableText
                    label={t("outreach.sheet.stepLine", { step: t(CALL_STEP_LABEL_KEYS[step.kind]) })}
                    value={step.line}
                    maxLength={DRAFT_LIMITS.stepLine}
                    onChange={(line) => setStep(index, line)}
                    onBlur={() => save("steps")}
                    className="leading-relaxed"
                  />
                </li>
              ))}
            </ol>
          ) : null}

          {used.length > 0 ? (
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-[13px] text-muted-foreground">{t("outreach.sheet.basedOn")}</span>
              {used.map((signal) => (
                <SignalBadge key={signal.id} signal={signal.kind} />
              ))}
            </div>
          ) : null}
        </div>
      </div>
      <DraftFooter
        request={request}
        capReached={capReached}
        cap={cap}
        onCopy={() => void copy(draftText(draft.channel, values, (kind) => t(CALL_STEP_LABEL_KEYS[kind])))}
      />
    </>
  );
};

const DraftsBody = ({ lead, channel, language }: { lead: DraftsLead; channel: DraftChannel; language: DraftLanguage }) => {
  const t = useTranslations();
  const trpc = useTRPC();
  const queryClient = useQueryClient();
  const id = useId();
  const [, setParams] = useDraftParams();
  const { data } = useSuspenseQuery({
    ...trpc.outreach.getByLead.queryOptions({ leadId: lead.id }),
    // a run writes back in a few seconds; polling stops as soon as nothing is drafting
    refetchInterval: (query) => (query.state.data?.items.some((item) => item.status === "drafting") ? DRAFT_POLL_MS : false),
  });
  const start = useStartDraft();
  // the draft this sheet started: it can land before the first poll ever sees it drafting
  const started = useRef<string | null>(null);
  const refreshHistory = () => void queryClient.invalidateQueries(trpc.leads.getOne.queryFilter({ id: lead.id }));

  const draft = data.items.find((item) => item.channel === channel && item.language === language);
  const capReached = data.remainingToday <= 0;
  const isDemo = useIsDemo();
  const busy = start.isPending || draft?.status === "drafting";
  const request = () =>
    start.mutate(
      { leadId: lead.id, channel, language },
      {
        onSuccess: ({ draftId }) => {
          // the refetch after the start may already hold the finished draft
          const cached = queryClient.getQueryData(trpc.outreach.getByLead.queryKey({ leadId: lead.id }));
          const item = cached?.items.find((other) => other.id === draftId);
          if (item && item.status !== "drafting") refreshHistory();
          else started.current = draftId;
        },
      },
    );

  // a draft just landed: the lead's history gained its «brouillon rédigé» line
  const drafting = useRef(new Set<string>());
  useEffect(() => {
    const now = new Set(data.items.filter((item) => item.status === "drafting").map((item) => item.id));
    let landed = [...drafting.current].some((draftId) => !now.has(draftId));
    drafting.current = now;
    const mine = started.current ? data.items.find((item) => item.id === started.current) : undefined;
    if (mine && mine.status !== "drafting") {
      landed = true;
      started.current = null;
    }
    if (landed) void queryClient.invalidateQueries(trpc.leads.getOne.queryFilter({ id: lead.id }));
  }, [data.items, queryClient, trpc, lead.id]);

  let panel: ReactNode;
  let footer: ReactNode = null;
  if (busy) {
    panel = (
      <div role="status" aria-live="polite" className="grid gap-2.5 rounded-lg border p-4">
        <span className="sr-only">{t("outreach.sheet.drafting")}</span>
        <Skeleton className="h-4 w-2/3" />
        <Skeleton className="h-4 w-full" />
        <Skeleton className="h-4 w-11/12" />
        <Skeleton className="h-4 w-4/5" />
        <Skeleton className="h-4 w-1/2" />
      </div>
    );
  } else if (!draft) {
    panel = (
      <div className="grid justify-items-center gap-3 rounded-lg border border-dashed px-6 py-10 text-center">
        <p className="max-w-80 text-sm text-muted-foreground">{t("outreach.sheet.emptyDescription", { channel })}</p>
        <DemoLock locked={isDemo}>
          <Button onClick={request} disabled={isDemo || capReached}>
            <PencilIcon data-icon="inline-start" aria-hidden />
            {t("outreach.sheet.draft")}
          </Button>
        </DemoLock>
        {isDemo ? null : (
          <p className="text-xs text-muted-foreground">
            {capReached ? t("outreach.sheet.capReached", { cap: data.cap }) : t("outreach.sheet.costLeft", { count: data.remainingToday })}
          </p>
        )}
      </div>
    );
  } else if (draft.status === "failed") {
    panel = (
      <Alert variant="destructive">
        <AlertTitle>{t("outreach.sheet.failedTitle")}</AlertTitle>
        <AlertDescription>{t("outreach.sheet.failedDescription")}</AlertDescription>
      </Alert>
    );
    footer = <DraftFooter request={request} capReached={capReached} cap={data.cap} />;
  } else {
    panel = null;
  }

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-4">
      <Tabs value={channel} onValueChange={(next) => isChannel(next) && void setParams({ draftChannel: next })}>
        <TabsList variant="line" aria-label={t("outreach.sheet.tabsLabel")} className="w-full justify-start border-b">
          {DRAFT_CHANNELS.map((option) => {
            const Icon = CHANNEL_ICONS[option];
            return (
              <TabsTrigger key={option} value={option} className="flex-none px-3">
                <Icon aria-hidden />
                {t(CHANNEL_LABEL_KEYS[option])}
              </TabsTrigger>
            );
          })}
        </TabsList>
      </Tabs>

      <div className="flex items-center justify-between gap-3">
        <ToggleGroup
          aria-labelledby={`${id}-language`}
          variant="outline"
          value={[language]}
          onValueChange={(next) => {
            const value = next[0];
            if (isLanguage(value)) void setParams({ draftLanguage: value });
          }}
        >
          {DRAFT_LANGUAGES.map((option) => (
            <ToggleGroupItem key={option} value={option} className="px-4">
              {t(`outreach.languages.${option}`)}
            </ToggleGroupItem>
          ))}
        </ToggleGroup>
        <span id={`${id}-language`} className="sr-only">
          {t("outreach.sheet.languageLabel")}
        </span>
        <span className="text-[13px] text-muted-foreground">{t(`outreach.languageHints.${language}`)}</span>
      </div>

      {panel ? (
        <>
          <div className="min-h-0 flex-1 overflow-y-auto">{panel}</div>
          {footer}
        </>
      ) : draft ? (
        // keyed by the row only: a regeneration unmounts it behind the skeleton, a save must not
        <ReadyDraft key={draft.id} draft={draft} lead={lead} request={request} capReached={capReached} cap={data.cap} />
      ) : null}
    </div>
  );
};

// open while the url names a channel: «?brouillon=whatsapp&langue=darija» reopens the same tab after a reload
export const DraftsSheet = ({ lead }: { lead: DraftsLead }) => {
  const t = useTranslations("outreach.sheet");
  const isMobile = useIsMobile();
  const [{ draftChannel, draftLanguage }, setParams] = useDraftParams();
  const open = draftChannel !== null;
  const close = () => void setParams({ draftChannel: null, draftLanguage: null });

  const body = draftChannel ? (
    <Suspense fallback={<Skeleton className="h-48 w-full" />}>
      <DraftsBody lead={lead} channel={draftChannel} language={draftLanguage} />
    </Suspense>
  ) : null;

  if (isMobile) {
    return (
      <Drawer open={open} onOpenChange={(next) => !next && close()} showSwipeHandle>
        <DrawerContent className="max-h-[92dvh]">
          <DrawerHeader className="text-left">
            <DrawerTitle>{t("titleShort")}</DrawerTitle>
            <DrawerDescription>{t("description")}</DrawerDescription>
          </DrawerHeader>
          <div className="flex min-h-0 flex-1 flex-col px-4 pb-4">{body}</div>
        </DrawerContent>
      </Drawer>
    );
  }

  return (
    <Sheet open={open} onOpenChange={(next) => !next && close()}>
      <SheetContent side="right" showCloseButton={false} className="w-full gap-0 p-6 data-[side=right]:sm:max-w-[520px]">
        <SheetHeader className="flex-row items-start justify-between gap-4 p-0 pb-5">
          <div className="grid gap-1">
            <SheetTitle className="text-xl font-semibold">{t("title", { name: lead.companyName })}</SheetTitle>
            <SheetDescription>{t("description")}</SheetDescription>
          </div>
          <SheetClose render={<Button variant="ghost" size="icon-sm" aria-label={t("close")} />}>
            <XIcon aria-hidden />
          </SheetClose>
        </SheetHeader>
        {body}
      </SheetContent>
    </Sheet>
  );
};
