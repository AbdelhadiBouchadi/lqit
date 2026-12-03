"use client";

import { useTranslations } from "next-intl";
import { useState } from "react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { useConfirm } from "@/hooks/use-confirm";

import { SAMPLE_LEADS, SAMPLE_SEARCH } from "../../constants";

/** The four toast tones and the two confirmations of the design board, each a click away. */
export const FeedbackSample = () => {
  const t = useTranslations("system");
  const tLead = useTranslations("system.leadStatus");
  const tActions = useTranslations("common.actions");
  const [lastAnswer, setLastAnswer] = useState<boolean | null>(null);

  const [DeleteDialog, confirmDelete] = useConfirm({
    title: t("confirm.deleteTitle", { name: SAMPLE_LEADS[0]?.name ?? "" }),
    description: t("confirm.deleteDescription", { count: 4 }),
    confirmLabel: t("confirm.delete"),
    cancelLabel: t("confirm.keep"),
    variant: "destructive",
  });
  const [CancelRunDialog, confirmCancelRun] = useConfirm({
    title: t("confirm.cancelRunTitle"),
    description: t("confirm.cancelRunDescription", { count: 12 }),
    confirmLabel: t("confirm.confirmCancelRun"),
    cancelLabel: t("confirm.continueRun"),
    variant: "destructive",
  });

  const showToasts = () => {
    toast.success(t("toasts.profileSavedTitle"), { description: t("toasts.profileSavedDescription") });
    toast(t("toasts.searchStartedTitle"), { description: SAMPLE_SEARCH });
    toast(t("toasts.statusChangedTitle", { status: tLead("qualified") }), {
      action: { label: tActions("undo"), onClick: () => undefined },
    });
    toast.error(t("toasts.exportFailedTitle"), { description: t("toasts.exportFailedDescription") });
  };

  return (
    <div className="grid gap-3">
      <div className="flex flex-wrap gap-2">
        <Button variant="outline" onClick={showToasts}>
          {t("toasts.show")}
        </Button>
        <Button variant="destructive-outline" onClick={async () => setLastAnswer(await confirmDelete())}>
          {t("confirm.deleteLead")}
        </Button>
        <Button variant="destructive-outline" onClick={async () => setLastAnswer(await confirmCancelRun())}>
          {t("confirm.cancelRun")}
        </Button>
      </div>
      {lastAnswer === null ? null : (
        <p role="status" className="text-[13px] text-muted-foreground">
          {t("confirm.result", { answer: String(lastAnswer) })}
        </p>
      )}
      <DeleteDialog />
      <CancelRunDialog />
    </div>
  );
};
