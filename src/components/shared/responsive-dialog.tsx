"use client";

import type { ComponentProps, ReactNode } from "react";

import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Drawer, DrawerContent, DrawerDescription, DrawerFooter, DrawerHeader, DrawerTitle } from "@/components/ui/drawer";
import { useIsMobile } from "@/hooks/use-mobile";
import { cn } from "@/lib/utils";

interface Props {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: ReactNode;
  description?: ReactNode;
  children?: ReactNode;
  /**
   * The buttons, in reading order: cancel first, then the action. Desktop shows them in a right-aligned row;
   * the drawer stacks them full width with the action on top, where the thumb is.
   */
  footer?: ReactNode;
  /** What gets focus on open: a ref to the safe button for confirmations. Base UI's `initialFocus`. */
  initialFocus?: ComponentProps<typeof DialogContent>["initialFocus"];
  className?: string;
}

/**
 * Every modal in the app: Base UI Dialog from 768px, Base UI Drawer (swipe down) below. Both are Base UI, so title,
 * description and focus behave the same in either (docs/06-ui.md §5). No × button: the footer always has a way out,
 * and Escape, the backdrop and a swipe close it too.
 */
export const ResponsiveDialog = ({
  open,
  onOpenChange,
  title,
  description,
  children,
  footer,
  initialFocus,
  className,
}: Props) => {
  const isMobile = useIsMobile();

  if (isMobile) {
    return (
      <Drawer open={open} onOpenChange={onOpenChange} swipeDirection="down" showSwipeHandle>
        <DrawerContent initialFocus={initialFocus} className={className}>
          <DrawerHeader className="gap-1 px-4 pt-3 text-left">
            <DrawerTitle>{title}</DrawerTitle>
            {description ? <DrawerDescription className="text-pretty">{description}</DrawerDescription> : null}
          </DrawerHeader>
          {children ? <div className="px-4 pt-3">{children}</div> : null}
          {footer ? (
            <DrawerFooter className="flex-col-reverse gap-2 pt-5 [&>*]:h-10 [&>*]:w-full">{footer}</DrawerFooter>
          ) : null}
        </DrawerContent>
      </Drawer>
    );
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent showCloseButton={false} initialFocus={initialFocus} className={cn("gap-0", className)}>
        <DialogHeader className="gap-1.5">
          <DialogTitle>{title}</DialogTitle>
          {description ? <DialogDescription className="leading-relaxed text-pretty">{description}</DialogDescription> : null}
        </DialogHeader>
        {children ? <div className="pt-4">{children}</div> : null}
        {footer ? <div className="flex justify-end gap-2 pt-5">{footer}</div> : null}
      </DialogContent>
    </Dialog>
  );
};
