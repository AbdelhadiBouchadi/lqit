"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { CircleAlertIcon, RefreshCwIcon } from "lucide-react";
import { useTranslations } from "next-intl";
import { useEffect, useRef, useState } from "react";
import { Controller, useForm } from "react-hook-form";
import { toast } from "sonner";

import { FieldError } from "@/components/shared/field-error";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Field, FieldDescription, FieldLabel } from "@/components/ui/field";
import { InputGroup, InputGroupAddon, InputGroupInput, InputGroupText } from "@/components/ui/input-group";
import { Spinner } from "@/components/ui/spinner";
import { getErrorMessageKey, useErrorMessage } from "@/hooks/use-error-message";

import { DRAFT_ERROR_KEYS } from "../constants";
import { useOnboardingStep } from "../hooks/use-onboarding-step";
import { useDraftFromUrl, useStartManual } from "../hooks/use-profile-mutations";
import { draftFromUrlSchema } from "../schemas";
import type { BusinessProfileGetOne, DraftStart } from "../types";
import { ReadingPanel } from "./reading-panel";

interface Props {
  profile: BusinessProfileGetOne | null;
}

type WebsiteValues = { websiteUrl: string };

const hostOf = (url: string | null | undefined) => {
  if (!url) return "";
  try {
    return new URL(url).hostname;
  } catch {
    return "";
  }
};

export const WebsiteStep = ({ profile }: Props) => {
  const t = useTranslations("businessProfile.website");
  const tReading = useTranslations("businessProfile.reading");
  const toMessage = useErrorMessage();
  const [, setStep] = useOnboardingStep();
  const draft = useDraftFromUrl();
  const startManual = useStartManual();
  const [started, setStarted] = useState<DraftStart | null>(null);

  const status = profile?.draftStatus ?? "idle";
  const previousStatus = useRef(status);
  useEffect(() => {
    if (previousStatus.current === "drafting" && status === "ready") setStep("profil");
    previousStatus.current = status;
  }, [status, setStep]);

  const form = useForm<WebsiteValues>({
    resolver: zodResolver(draftFromUrlSchema, undefined, { raw: true }),
    defaultValues: { websiteUrl: hostOf(profile?.websiteUrl) },
  });

  if (profile && status === "drafting") {
    return (
      <ReadingPanel
        title={tReading("title", { host: hostOf(profile.websiteUrl) })}
        started={started}
        onSettled={() => setStarted(null)}
      />
    );
  }

  const mutationErrorKey = draft.error ? getErrorMessageKey(draft.error) : null;
  const capReached = profile?.draftsLeftToday === 0 || mutationErrorKey === "errors.profile.dailyLimit";
  const failureKey = capReached
    ? "errors.profile.dailyLimit"
    : (mutationErrorKey ?? (status === "failed" ? (profile?.draftError ?? DRAFT_ERROR_KEYS.failed) : null));
  const isPending = draft.isPending || startManual.isPending;
  // a draft finished while the tab was closed: offer it instead of a new analysis
  const canResume = status === "ready" && !profile?.confirmedAt && failureKey === null;

  const analyse = (values: WebsiteValues) => {
    draft.mutate(values, { onSuccess: setStarted });
  };

  const fillByHand = () => {
    startManual.mutate(undefined, {
      onSuccess: () => setStep("profil"),
      onError: (error) => toast.error(toMessage(error)),
    });
  };

  return (
    <div className="grid gap-6">
      <header className="grid gap-2">
        <h1 className="font-display text-3xl font-semibold tracking-[-0.02em] text-balance">{t("title")}</h1>
        <p className="text-muted-foreground">{t("description")}</p>
      </header>

      <form onSubmit={form.handleSubmit(analyse)} noValidate aria-busy={isPending} className="grid gap-3">
        <Controller
          control={form.control}
          name="websiteUrl"
          render={({ field, fieldState }) => {
            const invalid = fieldState.invalid || failureKey !== null;
            return (
              <Field data-invalid={fieldState.invalid}>
                <FieldLabel htmlFor="websiteUrl" className="sr-only">
                  {t("label")}
                </FieldLabel>
                <div className="flex gap-2">
                  <InputGroup className="h-10">
                    <InputGroupAddon>
                      <InputGroupText>{t("prefix")}</InputGroupText>
                    </InputGroupAddon>
                    <InputGroupInput
                      {...field}
                      id="websiteUrl"
                      inputMode="url"
                      autoComplete="url"
                      autoCapitalize="none"
                      autoFocus
                      spellCheck={false}
                      placeholder={t("placeholder")}
                      disabled={isPending}
                      aria-required
                      aria-invalid={invalid}
                      aria-describedby={
                        [fieldState.invalid ? "websiteUrl-error" : null, failureKey ? "website-alert" : null, "website-hint"]
                          .filter(Boolean)
                          .join(" ")
                      }
                    />
                  </InputGroup>
                  <Button type="submit" size="lg" className="h-10" disabled={isPending || capReached}>
                    {draft.isPending ? <Spinner aria-hidden /> : null}
                    {draft.isPending ? t("submitting") : t("submit")}
                  </Button>
                </div>
                {fieldState.invalid ? <FieldError id="websiteUrl-error" error={fieldState.error} /> : null}
                {failureKey ? null : <FieldDescription id="website-hint">{t("hint")}</FieldDescription>}
              </Field>
            );
          }}
        />

        {failureKey ? (
          <>
            <Alert id="website-alert" variant="destructive" data-testid="website-alert">
              <CircleAlertIcon aria-hidden />
              <AlertDescription className="text-foreground">
                <span className="font-semibold">{t("unreadableTitle")}</span> {toMessage(failureKey)}
              </AlertDescription>
            </Alert>
            <div className="flex flex-wrap items-center gap-2">
              {capReached ? null : (
                <Button type="submit" variant="outline" disabled={isPending}>
                  <RefreshCwIcon data-icon="inline-start" aria-hidden />
                  {t("retry")}
                </Button>
              )}
              <Button type="button" variant="ghost" onClick={fillByHand} disabled={isPending}>
                {t("fillByHand")}
              </Button>
            </div>
          </>
        ) : (
          <div className="grid justify-items-start gap-3">
            {canResume ? (
              <Button type="button" onClick={() => void setStep("profil")} disabled={isPending}>
                {t("resume")}
              </Button>
            ) : null}
            <Button type="button" variant="link" className="h-auto px-0" onClick={fillByHand} disabled={isPending}>
              {t("manual")}
            </Button>
          </div>
        )}
      </form>
    </div>
  );
};
