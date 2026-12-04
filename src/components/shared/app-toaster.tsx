"use client";

import { Toaster } from "@/components/ui/sonner";
import { useIsMobile } from "@/hooks/use-mobile";

/**
 * The theme comes from components/ui/sonner.tsx, which reads next-themes' `useTheme()`, so toasts follow the theme
 * switch live. Don't pass `theme` here: it would pin them.
 */
export const AppToaster = () => {
  const isMobile = useIsMobile();

  return <Toaster position={isMobile ? "top-center" : "bottom-right"} closeButton={false} />;
};
