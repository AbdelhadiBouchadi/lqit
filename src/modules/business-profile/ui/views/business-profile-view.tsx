"use client";

import { useSuspenseQuery } from "@tanstack/react-query";
import { BuildingIcon, CircleAlertIcon, RefreshCwIcon } from "lucide-react";
import Link from "next/link";
import { useTranslations } from "next-intl";
import { useState } from "react";
import { toast } from "sonner";

import { EmptyState } from "@/components/shared/empty-state";
import { ErrorState } from "@/components/shared/error-state";
import { LoadingState } from "@/components/shared/loading-state";
import { DemoLock } from "@/components/shared/demo-lock";
import { PageHeader } from "@/components/shared/page-header";
import { QueryBoundary } from "@/components/shared/query-boundary";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Spinner } from "@/components/ui/spinner";
import { useErrorMessage } from "@/hooks/use-error-message";
import { useConfirm } from "@/hooks/use-confirm";
import { useIsDemo } from "@/modules/dashboard/hooks/use-is-demo";
import { useTRPC } from "@/trpc/client";

import { ONBOARDING_PATH } from "../../constants";
import { useDraftFromUrl, useUpdateProfile } from "../../hooks/use-profile-mutations";
import type { BusinessProfileFormInput } from "../../schemas";
import type { DraftStart } from "../../types";
import { ProfileForm } from "../profile-form";
import { ReadingPanel } from "../reading-panel";
import { ManualModePanel, SourcePagesPanel } from "../source-pages-panel";

const FORM_ID = "mon-entreprise";

const BusinessProfileView = () => {
  const t = useTranslations("businessProfile");
  const toMessage = useErrorMessage();
  const trpc = useTRPC();
  const { data: profile } = useSuspenseQuery(trpc.businessProfile.get.queryOptions());
  const update = useUpdateProfile();
  const draft = useDraftFromUrl();
  const [started, setStarted] = useState<DraftStart | null>(null);
  const isDemo = useIsDemo();
  const [ConfirmDialog, confirm] = useConfirm({
    title: t("company.redraftTitle"),
    description: t("company.redraftDescription"),
    confirmLabel: t("company.redraftConfirm"),
    cancelLabel: t("company.cancel"),
  });

  if (!profile) {
    return (
      <>
        <PageHeader title={t("company.title")} description={t("company.description")} />
        <EmptyState
          icon={BuildingIcon}
          title={t("company.emptyTitle")}
          description={t("company.emptyDescription")}
          action={<Button nativeButton={false} render={<Link href={ONBOARDING_PATH} />}>{t("company.start")}</Button>}
        />
      </>
    );
  }

  const isDrafting = profile.draftStatus === "drafting";
  const isManual = profile.draftedAt === null;
  const isBusy = update.isPending || draft.isPending || isDrafting;

  const save = (values: BusinessProfileFormInput) => {
    update.mutate(values, {
      onSuccess: () => toast.success(t("form.saved")),
      onError: (error) => toast.error(toMessage(error)),
    });
  };

  const redraft = async () => {
    if (!profile.websiteUrl) {
      toast.error(t("company.redraftNoSite"));
      return;
    }
    if (!(await confirm())) return;
    draft.mutate(
      { websiteUrl: profile.websiteUrl },
      { onSuccess: setStarted, onError: (error) => toast.error(toMessage(error)) },
    );
  };

  return (
    <>
      <ConfirmDialog />
      <PageHeader
        title={t("company.title")}
        description={t("company.description")}
        actions={
          <>
            <DemoLock locked={isDemo}>
              <Button variant="outline" onClick={redraft} disabled={isDemo || isBusy || profile.draftsLeftToday === 0}>
                {draft.isPending ? <Spinner aria-hidden /> : <RefreshCwIcon data-icon="inline-start" aria-hidden />}
                {t("company.redraft")}
              </Button>
            </DemoLock>
            <Button type="submit" form={FORM_ID} disabled={isBusy}>
              {update.isPending ? <Spinner aria-hidden /> : null}
              {update.isPending ? t("form.saving") : t("form.save")}
            </Button>
          </>
        }
      />

      <div className="grid items-start gap-8 lg:grid-cols-[minmax(0,1fr)_400px]">
        <div className="grid gap-6">
          {isDrafting ? (
            <ReadingPanel
              title={t("company.readingTitle")}
              started={started}
              onSettled={() => setStarted(null)}
              headingLevel="h2"
              className="rounded-xl border bg-card p-5"
            />
          ) : null}
          {profile.draftStatus === "failed" && profile.draftError ? (
            <Alert variant="destructive">
              <CircleAlertIcon aria-hidden />
              <AlertDescription className="text-foreground">
                <span className="font-semibold">{t("website.unreadableTitle")}</span> {toMessage(profile.draftError)}
              </AlertDescription>
            </Alert>
          ) : null}
          <ProfileForm
            key={profile.draftedAt?.getTime() ?? "manual"}
            profile={profile}
            formId={FORM_ID}
            showAiBadges={!isManual}
            isPending={isBusy}
            onSubmit={save}
          />
        </div>
        {isManual ? (
          <ManualModePanel />
        ) : (
          <SourcePagesPanel pages={profile.sourcePages} draftedAt={profile.draftedAt} />
        )}
      </div>
    </>
  );
};

export default BusinessProfileView;

export const BusinessProfileViewLoading = () => <LoadingState variant="panel" className="min-h-80" />;

export const BusinessProfileViewError = ({ onRetry }: { onRetry: () => void }) => {
  const t = useTranslations("businessProfile.company");
  return <ErrorState title={t("errorTitle")} onRetry={onRetry} />;
};

export const BusinessProfileSection = () => (
  <QueryBoundary loading={<BusinessProfileViewLoading />} error={(retry) => <BusinessProfileViewError onRetry={retry} />}>
    <BusinessProfileView />
  </QueryBoundary>
);
