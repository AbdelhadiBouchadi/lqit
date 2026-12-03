"use client";

import { useRef } from "react";

import { Button } from "@/components/ui/button";

import { ResponsiveDialog } from "./responsive-dialog";

export interface ConfirmOptions {
  title: string;
  description?: string;
  confirmLabel: string;
  cancelLabel: string;
  /** destructive: a red confirm button («Supprimer», «Annuler la recherche»). */
  variant?: "default" | "destructive";
}

interface Props extends ConfirmOptions {
  open: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}

/**
 * A yes/no question before an action that can't be undone (confirm-dialog.png, run-cancel-confirm.png).
 * Focus starts on the safe button, so Enter never deletes by accident. Use it through `useConfirm`.
 */
export const ConfirmDialog = ({
  open,
  title,
  description,
  confirmLabel,
  cancelLabel,
  variant = "default",
  onConfirm,
  onCancel,
}: Props) => {
  const cancelRef = useRef<HTMLButtonElement>(null);

  return (
    <ResponsiveDialog
      open={open}
      onOpenChange={(next) => {
        if (!next) onCancel();
      }}
      title={title}
      description={description}
      initialFocus={cancelRef}
      footer={
        <>
          <Button ref={cancelRef} variant="outline" onClick={onCancel}>
            {cancelLabel}
          </Button>
          <Button variant={variant === "destructive" ? "destructive" : "default"} onClick={onConfirm}>
            {confirmLabel}
          </Button>
        </>
      }
    />
  );
};
