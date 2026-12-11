import type { inferRouterOutputs } from "@trpc/server";

import type { AppRouter } from "@/trpc/routers/_app";

type OutreachOutputs = inferRouterOutputs<AppRouter>["outreach"];

export type DraftsByLead = OutreachOutputs["getByLead"];
export type OutreachDraft = DraftsByLead["items"][number];

export enum DraftChannel {
  Email = "email",
  Whatsapp = "whatsapp",
  Call = "call",
}

export enum DraftLanguage {
  Fr = "fr",
  DarijaLatin = "darija_latin",
}

export enum DraftStatus {
  Drafting = "drafting",
  Ready = "ready",
  Failed = "failed",
}
