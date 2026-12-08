"use client";

import { useSuspenseQuery } from "@tanstack/react-query";
import { SearchXIcon } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { useState } from "react";
import { toast } from "sonner";

import { EmptyState } from "@/components/shared/empty-state";
import { ErrorState } from "@/components/shared/error-state";
import { LoadingState } from "@/components/shared/loading-state";
import { PageHeader } from "@/components/shared/page-header";
import { QueryBoundary } from "@/components/shared/query-boundary";
import { Button } from "@/components/ui/button";
import { useConfirm } from "@/hooks/use-confirm";
import { useErrorMessage } from "@/hooks/use-error-message";
import { useTRPC } from "@/trpc/client";

import { ICP_LIST_PATH } from "../../constants";
import { useRemoveIcp, useUpdateIcp } from "../../hooks/use-icp-mutations";
import type { IcpFormInput } from "../../schemas";
import { IcpForm } from "../icp-form";

interface Props {
  icpId: string;
}

export const IcpNotFound = () => {
  const t = useTranslations("icps.detail");
  return (
    <EmptyState
      icon={SearchXIcon}
      title={t("notFoundTitle")}
      description={t("notFoundDescription")}
      action={
        <Button variant="outline" nativeButton={false} render={<Link href={ICP_LIST_PATH} />}>
          {t("backToList")}
        </Button>
      }
    />
  );
};

const IcpIdView = ({ icpId }: Props) => {
  const t = useTranslations("icps");
  const toMessage = useErrorMessage();
  const router = useRouter();
  const trpc = useTRPC();
  const { data: icp } = useSuspenseQuery(trpc.icps.getOne.queryOptions({ id: icpId }));
  const update = useUpdateIcp();
  const remove = useRemoveIcp();
  // held through the navigation, so the buttons don't come back to life before /icp shows
  const [isLeaving, setIsLeaving] = useState(false);
  const [ConfirmDialog, confirm] = useConfirm({
    title: t("delete.title"),
    description: t("delete.description"),
    confirmLabel: t("delete.confirm"),
    cancelLabel: t("delete.keep"),
    variant: "destructive",
  });

  if (!icp) return <IcpNotFound />;

  const save = async (values: IcpFormInput) => {
    try {
      const saved = await update.mutateAsync({ ...values, id: icp.id });
      toast.success(t("form.saved"));
      return saved;
    } catch (error) {
      toast.error(toMessage(error));
      return null;
    }
  };

  const destroy = async () => {
    if (!(await confirm())) return;
    remove.mutate(
      { id: icp.id },
      {
        onSuccess: () => {
          setIsLeaving(true);
          toast.success(t("delete.deleted"));
          router.push(ICP_LIST_PATH);
        },
        onError: (error) => toast.error(toMessage(error)),
      },
    );
  };

  return (
    <>
      <ConfirmDialog />
      <PageHeader title={icp.name} />
      <IcpForm
        key={icp.id}
        icp={icp}
        isPending={update.isPending}
        onSubmit={save}
        onDelete={destroy}
        isDeleting={remove.isPending || isLeaving}
      />
    </>
  );
};

export default IcpIdView;

export const IcpIdViewLoading = () => <LoadingState variant="panel" className="min-h-96" />;

export const IcpIdViewError = ({ onRetry }: { onRetry: () => void }) => {
  const t = useTranslations("icps.detail");
  return <ErrorState title={t("errorTitle")} onRetry={onRetry} />;
};

export const IcpIdSection = ({ icpId }: Props) => (
  <QueryBoundary loading={<IcpIdViewLoading />} error={(retry) => <IcpIdViewError onRetry={retry} />}>
    <IcpIdView icpId={icpId} />
  </QueryBoundary>
);
