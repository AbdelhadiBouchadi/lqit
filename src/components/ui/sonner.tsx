"use client"

import { useTheme } from "next-themes"
import { Toaster as Sonner, type ToasterProps } from "sonner"
import { CheckIcon, InfoIcon, TriangleAlertIcon, CircleAlertIcon, Loader2Icon } from "lucide-react"

// Lqit (toasts.png): card surface, 1px border, float shadow, no coloured backgrounds. Only the icon carries the tone.
const Toaster = ({ ...props }: ToasterProps) => {
  const { theme = "system" } = useTheme()

  return (
    <Sonner
      theme={theme as ToasterProps["theme"]}
      className="toaster group"
      icons={{
        success: (
          <CheckIcon className="size-4 text-success" />
        ),
        info: (
          <InfoIcon className="size-4 text-primary" />
        ),
        warning: (
          <TriangleAlertIcon className="size-4 text-warning" />
        ),
        error: (
          <CircleAlertIcon className="size-4 text-destructive" />
        ),
        loading: (
          <Loader2Icon className="size-4 animate-spin text-muted-foreground" />
        ),
      }}
      style={
        {
          "--normal-bg": "var(--card)",
          "--normal-text": "var(--card-foreground)",
          "--normal-border": "var(--border)",
          "--border-radius": "calc(var(--radius) + 2px)",
          "--width": "360px",
        } as React.CSSProperties
      }
      toastOptions={{
        classNames: {
          toast: "cn-toast gap-2.5! px-3.5! py-3! text-[13.5px]! shadow-float! items-start!",
          title: "font-semibold! text-[13.5px]! leading-snug!",
          description: "text-muted-foreground! text-[13.5px]! leading-snug!",
          icon: "mt-px!",
          actionButton:
            "h-7! self-center! rounded-md! border! border-border! bg-background! px-2.5! text-[13px]! font-medium! text-foreground! hover:bg-muted! focus-visible:ring-3! focus-visible:ring-ring/50!",
          cancelButton: "h-7! self-center! rounded-md! bg-muted! px-2.5! text-[13px]! text-foreground!",
        },
      }}
      {...props}
    />
  )
}

export { Toaster }
