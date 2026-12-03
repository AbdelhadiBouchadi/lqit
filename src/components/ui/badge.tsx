import { mergeProps } from "@base-ui/react/merge-props"
import { useRender } from "@base-ui/react/use-render"
import { cva, type VariantProps } from "class-variance-authority"
import { cn } from "cn"

// Lqit: 4px radius (rounded-sm), 22px tall, 12.5px text, as in design/lqit-screens-v1.html (`.st`, `.bdg`).
const badgeVariants = cva(
  "group/badge inline-flex h-[22px] w-fit shrink-0 items-center justify-center gap-1.5 overflow-hidden rounded-sm border border-transparent px-2 text-[12.5px] font-medium whitespace-nowrap transition-all focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50 has-data-[icon=inline-end]:pr-1.5 has-data-[icon=inline-start]:pl-1.5 aria-invalid:border-destructive aria-invalid:ring-destructive/20 dark:aria-invalid:ring-destructive/40 [&>svg]:pointer-events-none [&>svg]:size-3.5!",
  {
    variants: {
      variant: {
        default: "bg-primary text-primary-foreground [a]:hover:bg-primary/80",
        secondary:
          "bg-secondary text-secondary-foreground [a]:hover:bg-secondary/80",
        destructive:
          "bg-destructive/10 text-destructive focus-visible:ring-destructive/20 dark:bg-destructive/20 dark:focus-visible:ring-destructive/40 [a]:hover:bg-destructive/20",
        outline:
          "border-border text-foreground [a]:hover:bg-muted [a]:hover:text-muted-foreground",
        ghost:
          "hover:bg-muted hover:text-muted-foreground dark:hover:bg-muted/50",
        link: "text-primary underline-offset-4 hover:underline",
        // Lead statuses. «Nouveau» carries a <FoundMarker decorative /> as its first child: the citron is never a badge fill.
        "status-new": "border-border bg-background text-foreground",
        "status-qualified": "bg-accent text-accent-foreground",
        "status-contacted": "border-border bg-background text-foreground",
        "status-won":
          "border-[color-mix(in_oklab,var(--success)_40%,var(--border))] bg-background text-success",
        "status-lost": "bg-muted text-muted-foreground",
        "status-discarded": "bg-muted text-muted-foreground",
        // Run statuses: 24px, 13px; the icon (clock, spinner, check, alert, ban) is the consumer's first child.
        "run-queued": "h-6 px-2.5 text-[13px] bg-muted text-muted-foreground",
        "run-running": "h-6 px-2.5 text-[13px] bg-accent text-accent-foreground",
        "run-completed":
          "h-6 px-2.5 text-[13px] border-[color-mix(in_oklab,var(--success)_40%,var(--border))] text-success",
        "run-failed":
          "h-6 px-2.5 text-[13px] border-[color-mix(in_oklab,var(--destructive)_40%,var(--border))] text-destructive",
        "run-canceled": "h-6 px-2.5 text-[13px] bg-muted text-muted-foreground",
        // Labels: «Proposé par l’IA» on AI-drafted fields, «Plus tard» on a source not wired yet.
        ai: "h-5 gap-1 px-1.5 text-xs bg-accent text-accent-foreground [&>svg]:size-3!",
        later: "h-5 px-1.5 text-xs bg-muted text-muted-foreground",
      },
    },
    defaultVariants: {
      variant: "default",
    },
  }
)

function Badge({
  className,
  variant = "default",
  render,
  ...props
}: useRender.ComponentProps<"span"> & VariantProps<typeof badgeVariants>) {
  return useRender({
    defaultTagName: "span",
    props: mergeProps<"span">(
      {
        className: cn(badgeVariants({ variant }), className),
      },
      props
    ),
    render,
    state: {
      slot: "badge",
      variant,
    },
  })
}

export { Badge, badgeVariants }
