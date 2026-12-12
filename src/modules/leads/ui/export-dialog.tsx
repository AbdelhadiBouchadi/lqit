"use client";

import { useQuery } from "@tanstack/react-query";
import { InfoIcon } from "lucide-react";
import { useTranslations } from "next-intl";

import { ResponsiveDialog } from "@/components/shared/responsive-dialog";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Spinner } from "@/components/ui/spinner";
import { useTRPC } from "@/trpc/client";

import { EXPORT_MAX } from "../constants";
import { type ExportTarget, useExportLeads } from "../hooks/use-lead-mutations";
import { filtersOf } from "../lib/filter-state";

// the order of the file's columns, built on the server from the same keys
const EXPORT_COLUMN_KEYS = [
  "company",
  "category",
  "address",
  "neighbourhood",
  "city",
  "phone",
  "email",
  "website",
  "facebook",
  "instagram",
  "score",
  "fit",
  "need",
  "signals",
  "status",
  "icp",
  "search",
  "source",
  "foundAt",
] as const;

interface Props {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  target: ExportTarget;
  onExported?: () => void;
}

const useTargetCount = (target: ExportTarget, enabled: boolean) => {
  const trpc = useTRPC();
  const filters = target.mode === "filters" ? filtersOf(target) : {};
  const { data } = useQuery({ ...trpc.leads.getMany.queryOptions({ ...filters, page: 1 }), enabled: enabled && target.mode === "filters" });
  return target.mode === "selection" ? target.ids.length : (data?.total ?? null);
};

export const ExportDialog = ({ open, onOpenChange, target, onExported }: Props) => {
  const t = useTranslations("leads.export");
  const exportLeads = useExportLeads();
  const count = useTargetCount(target, open);
  const shown = count === null ? null : Math.min(count, EXPORT_MAX);

  return (
    <ResponsiveDialog
      open={open}
      onOpenChange={onOpenChange}
      title={t("title", { count: shown ?? 0 })}
      description={t("description")}
      footer={
        <>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            {t("cancel")}
          </Button>
          <Button
            disabled={exportLeads.isPending || count === 0}
            onClick={() =>
              exportLeads.mutate(target, {
                onSuccess: () => {
                  onOpenChange(false);
                  onExported?.();
                },
              })
            }
          >
            {exportLeads.isPending ? <Spinner aria-hidden /> : null}
            {exportLeads.isPending ? t("submitting") : t("submit")}
          </Button>
        </>
      }
    >
      <div className="grid gap-3 text-sm">
        <p className="text-muted-foreground">{EXPORT_COLUMN_KEYS.map((key) => t(`columns.${key}`)).join(", ")}</p>
        {count !== null && count > EXPORT_MAX ? <p className="text-muted-foreground">{t("limit", { max: EXPORT_MAX })}</p> : null}
        <Alert>
          <InfoIcon aria-hidden />
          <AlertDescription>{t("alert")}</AlertDescription>
        </Alert>
        <p className="text-[13px] text-muted-foreground">{t("credit")}</p>
      </div>
    </ResponsiveDialog>
  );
};
