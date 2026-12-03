"use client";

import { Toaster } from "@/components/ui/sonner";
import { useIsMobile } from "@/hooks/use-mobile";

/**
 * The app's single <Toaster />: bottom-right on desktop, top on mobile (toasts.png).
 * The theme comes from components/ui/sonner.tsx, which reads next-themes' `useTheme()` (default "system"), so toasts
 * follow the Clair / Sombre / Système switch live. Don't pass `theme` here: it would pin them.
 * Usage: `toast.success(t("…"), { description, action: { label: t("common.actions.undo"), onClick } })`.
 */
export const AppToaster = () => {
  const isMobile = useIsMobile();

  return <Toaster position={isMobile ? "top-center" : "bottom-right"} closeButton={false} />;
};
