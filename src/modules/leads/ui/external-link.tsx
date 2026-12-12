import { ExternalLinkIcon } from "lucide-react";
import type { ReactNode } from "react";

import { safeExternalUrl } from "@/lib/safe-url";
import { cn } from "@/lib/utils";

// a link from data: plain text when the url isn't a clean http(s) one
export const ExternalLink = ({ href, children, className, icon = false }: { href: string | null; children: ReactNode; className?: string; icon?: boolean }) => {
  const safe = safeExternalUrl(href);
  if (!safe) return <span className={className}>{children}</span>;
  return (
    <a
      href={safe}
      target="_blank"
      rel="noopener noreferrer nofollow"
      className={cn("inline-flex min-w-0 items-center gap-1 text-primary underline-offset-3 hover:underline", className)}
    >
      <span className="truncate">{children}</span>
      {icon ? <ExternalLinkIcon aria-hidden className="size-3.5 shrink-0" /> : null}
    </a>
  );
};
