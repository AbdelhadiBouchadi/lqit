"use client";

import { useSuspenseQuery } from "@tanstack/react-query";
import { MailIcon, MessageSquareIcon, PencilIcon, PhoneIcon } from "lucide-react";
import { useTranslations } from "next-intl";

import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { useTRPC } from "@/trpc/client";

import { CHANNEL_ROW_KEYS, DRAFT_CHANNELS, type DraftChannel } from "../constants";
import { useDraftParams } from "../hooks/use-draft-params";

const CHANNEL_ICONS = { email: MailIcon, whatsapp: MessageSquareIcon, call: PhoneIcon } as const satisfies Record<DraftChannel, unknown>;

// «Rédiger» or «Voir»: a channel with any draft, in either language, opens straight on it
export const ContactPanel = ({ leadId }: { leadId: string }) => {
  const t = useTranslations();
  const trpc = useTRPC();
  const { data } = useSuspenseQuery(trpc.outreach.getByLead.queryOptions({ leadId }));
  const [{ draftLanguage }, setParams] = useDraftParams();

  return (
    <Card>
      <CardHeader className="border-b">
        <CardTitle>{t("leads.contact.title")}</CardTitle>
      </CardHeader>
      <CardContent className="grid gap-3">
        <p className="text-[13px] text-muted-foreground">{t("leads.contact.hint")}</p>
        <ul className="grid gap-2">
          {DRAFT_CHANNELS.map((channel) => {
            const Icon = CHANNEL_ICONS[channel];
            const existing = data.items.find((item) => item.channel === channel && item.language === draftLanguage)
              ?? data.items.find((item) => item.channel === channel);
            return (
              <li key={channel} className="flex items-center justify-between gap-3 rounded-lg border py-2 pr-2 pl-3">
                <span className="flex items-center gap-2.5 text-sm font-medium">
                  <Icon aria-hidden className="size-4 text-primary" />
                  {t(CHANNEL_ROW_KEYS[channel])}
                </span>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => void setParams({ draftChannel: channel, draftLanguage: existing?.language ?? draftLanguage })}
                >
                  <PencilIcon data-icon="inline-start" aria-hidden />
                  {existing ? t("leads.contact.view") : t("leads.contact.draft")}
                </Button>
              </li>
            );
          })}
        </ul>
      </CardContent>
    </Card>
  );
};
