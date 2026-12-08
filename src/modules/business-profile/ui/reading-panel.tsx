"use client";

import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useTranslations } from "next-intl";

import { cn } from "@/lib/utils";
import { useTRPC } from "@/trpc/client";

import { useInvalidateProfile } from "../hooks/use-profile-mutations";
import type { DraftStart } from "../types";
import { DraftProgressList } from "./draft-progress";

interface Props {
  title: string;
  // the token from draftFromUrl; after a reload it comes from getLiveToken instead
  started: DraftStart | null;
  // the parent drops its own run handle here, once the profile is fresh
  onSettled?: () => void;
  headingLevel?: "h1" | "h2";
  className?: string;
}

// the run id is stored just after the trigger, so a reload in that instant finds no token yet
const NO_TOKEN_POLL_MS = 2000;

export const ReadingPanel = ({ title, started, onSettled, headingLevel = "h1", className }: Props) => {
  const t = useTranslations("businessProfile.reading");
  const trpc = useTRPC();
  const queryClient = useQueryClient();
  const invalidate = useInvalidateProfile();
  const { data: stored } = useQuery({
    ...trpc.businessProfile.getLiveToken.queryOptions(),
    enabled: !started,
    staleTime: 0,
  });
  const live = started ?? stored ?? null;

  // without a token there is nothing to subscribe to, so the profile row is polled until it moves on
  useQuery({
    ...trpc.businessProfile.get.queryOptions(),
    enabled: !live,
    refetchInterval: NO_TOKEN_POLL_MS,
  });

  // getLiveToken marks a row the task left «drafting» as failed, so it runs once before the refetch
  const settle = async () => {
    await queryClient.fetchQuery({ ...trpc.businessProfile.getLiveToken.queryOptions(), staleTime: 0 }).catch(() => null);
    await invalidate();
    onSettled?.();
  };

  const Heading = headingLevel;
  return (
    <div className={cn("grid gap-6", className)} data-testid="reading-panel">
      <header className="grid gap-2">
        <Heading
          className={cn(
            "font-display font-semibold tracking-[-0.02em] text-balance",
            headingLevel === "h1" ? "text-3xl" : "text-xl",
          )}
        >
          {title}
        </Heading>
        <p className="text-muted-foreground">{t("description")}</p>
      </header>
      <DraftProgressList live={live} onComplete={() => void settle()} />
    </div>
  );
};
