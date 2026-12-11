"use client";

import { ChevronDownIcon } from "lucide-react";
import { useTranslations } from "next-intl";

import { LeadStatusBadge } from "@/components/shared/lead-status-badge";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { cn } from "@/lib/utils";

import { LEAD_STATUS_LABEL_KEYS, LEAD_STATUSES, type LeadStatus } from "../constants";
import { useChangeLeadStatus } from "../hooks/use-lead-mutations";

interface Props {
  leadId: string;
  companyName: string;
  status: LeadStatus;
  // cell: the badge itself opens the menu; button: «Statut : Nouveau ⌄» on the lead page
  variant?: "cell" | "button";
  className?: string;
}

const isLeadStatus = (value: unknown): value is LeadStatus => LEAD_STATUSES.includes(value as LeadStatus);

// the one status control: the table cell, the lead page and the mobile cards all go through it
export const StatusSelect = ({ leadId, companyName, status, variant = "cell", className }: Props) => {
  const t = useTranslations();
  const { change, isPending } = useChangeLeadStatus();
  const label = t(LEAD_STATUS_LABEL_KEYS[status]);

  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        disabled={isPending}
        aria-label={t("leads.detail.statusAria", { name: companyName, status: label })}
        // a click in a table row must not open the lead
        onClick={(event) => event.stopPropagation()}
        render={
          variant === "button" ? (
            <Button variant="outline" className={className} />
          ) : (
            <button
              type="button"
              className={cn(
                "rounded-md outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50 disabled:opacity-60",
                className,
              )}
            />
          )
        }
      >
        {variant === "button" ? (
          <>
            {t("leads.detail.statusLabel", { status: label })}
            <ChevronDownIcon data-icon="inline-end" aria-hidden />
          </>
        ) : (
          <LeadStatusBadge status={status} className="cursor-pointer" />
        )}
      </DropdownMenuTrigger>
      <DropdownMenuContent align={variant === "button" ? "end" : "start"} className="w-44" onClick={(event) => event.stopPropagation()}>
        <DropdownMenuRadioGroup
          value={status}
          onValueChange={(next) => {
            if (isLeadStatus(next) && next !== status) void change(leadId, next);
          }}
        >
          {LEAD_STATUSES.map((option) => (
            <DropdownMenuRadioItem key={option} value={option}>
              {t(LEAD_STATUS_LABEL_KEYS[option])}
            </DropdownMenuRadioItem>
          ))}
        </DropdownMenuRadioGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  );
};
