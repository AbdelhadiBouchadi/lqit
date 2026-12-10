"use client";

import { useSuspenseQuery } from "@tanstack/react-query";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { useState } from "react";
import { toast } from "sonner";

import { ErrorState } from "@/components/shared/error-state";
import { LoadingState } from "@/components/shared/loading-state";
import { PageHeader } from "@/components/shared/page-header";
import { QueryBoundary } from "@/components/shared/query-boundary";
import { useErrorMessage } from "@/hooks/use-error-message";
import { useTRPC } from "@/trpc/client";

import { icpPath } from "../../constants";
import { useCreateIcp } from "../../hooks/use-icp-mutations";
import type { IcpFormInput } from "../../schemas";
import { IcpForm } from "../icp-form";

const NewIcpView = () => {
  const t = useTranslations("icps");
  const toMessage = useErrorMessage();
  const router = useRouter();
  const trpc = useTRPC();
  const { data: profile } = useSuspenseQuery(trpc.businessProfile.get.queryOptions());
  const create = useCreateIcp();
  const [isLeaving, setIsLeaving] = useState(false);

  const save = (values: IcpFormInput) => {
    create.mutate(values, {
      onSuccess: (row) => {
        setIsLeaving(true);
        toast.success(t("form.created"));
        router.push(icpPath(row.id));
      },
      onError: (error) => toast.error(toMessage(error)),
    });
  };

  return (
    <>
      <PageHeader title={t("detail.newTitle")} description={t("detail.newDescription")} />
      <IcpForm
        defaultCities={profile?.serviceArea ?? []}
        companyName={profile?.companyName ?? null}
        isPending={create.isPending || isLeaving}
        onSubmit={save}
      />
    </>
  );
};

export default NewIcpView;

export const NewIcpViewLoading = () => <LoadingState variant="panel" className="min-h-96" />;

export const NewIcpViewError = ({ onRetry }: { onRetry: () => void }) => {
  const t = useTranslations("icps.detail");
  return <ErrorState title={t("errorTitle")} onRetry={onRetry} />;
};

export const NewIcpSection = () => (
  <QueryBoundary loading={<NewIcpViewLoading />} error={(retry) => <NewIcpViewError onRetry={retry} />}>
    <NewIcpView />
  </QueryBoundary>
);
