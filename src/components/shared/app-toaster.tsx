"use client";

import { Toaster } from "@/components/ui/sonner";
import { useIsMobile } from "@/hooks/use-mobile";

/**
 * The app's single <Toaster />: bottom-right on desktop, top on mobile (toasts.png).
 * v1 has no theme switch, so toasts stay light whatever the OS says; a later dark switch drops `theme`.
 * Usage: `toast.success(t("…"), { description, action: { label: t("common.actions.undo"), onClick } })`.
 */
export const AppToaster = () => {
  const isMobile = useIsMobile();

  return <Toaster theme="light" position={isMobile ? "top-center" : "bottom-right"} closeButton={false} />;
};
