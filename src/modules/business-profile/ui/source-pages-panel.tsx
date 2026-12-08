"use client";

import { ChevronDownIcon, FileTextIcon, InfoIcon } from "lucide-react";
import { useTranslations } from "next-intl";

import { RelativeTime } from "@/components/shared/relative-time";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { displayUrl, safeExternalUrl } from "@/lib/safe-url";
import { cn } from "@/lib/utils";

import type { BusinessProfileGetOne } from "../types";

interface Props {
  pages: BusinessProfileGetOne["sourcePages"];
  draftedAt: Date | null;
  className?: string;
}

const PageList = ({ pages }: Pick<Props, "pages">) => {
  const t = useTranslations("businessProfile.sources");
  return (
    <ul className="grid gap-4">
      {pages.map((page) => {
        const href = safeExternalUrl(page.url);
        const label = displayUrl(page.url);
        return (
          <li key={page.url} className="grid gap-1">
            <span className="flex min-w-0 items-center gap-2 text-sm font-medium">
              <FileTextIcon aria-hidden className="size-4 shrink-0 text-muted-foreground" />
              {href ? (
                <a
                  href={href}
                  target="_blank"
                  rel="noopener noreferrer nofollow"
                  className="truncate underline-offset-4 hover:underline"
                >
                  {label}
                </a>
              ) : (
                <span className="truncate">{label}</span>
              )}
            </span>
            {page.excerpt ? (
              <p className="text-[13px] text-pretty text-muted-foreground">{t("quote", { excerpt: page.excerpt })}</p>
            ) : null}
          </li>
        );
      })}
    </ul>
  );
};

// on mobile the panel sits under the form, folded; from lg it's a card beside it
export const SourcePagesPanel = ({ pages, draftedAt, className }: Props) => {
  const t = useTranslations("businessProfile.sources");
  const summary = draftedAt
    ? t.rich("summary", { count: pages.length, when: () => <RelativeTime date={draftedAt} /> })
    : null;

  const note = (
    <Alert variant="info">
      <InfoIcon aria-hidden />
      <AlertDescription>{t("note")}</AlertDescription>
    </Alert>
  );

  return (
    <aside aria-labelledby="pages-lues" className={cn("rounded-xl border bg-card", className)}>
      <div className="hidden lg:block">
        <div className="flex items-baseline justify-between gap-3 border-b px-5 py-4">
          <h2 id="pages-lues" className="text-sm font-semibold">
            {t("title")}
          </h2>
          {summary ? <p className="text-[13px] text-muted-foreground">{summary}</p> : null}
        </div>
        <div className="grid gap-5 px-5 py-4">
          <PageList pages={pages} />
          {note}
        </div>
      </div>

      <details className="group lg:hidden">
        <summary className="flex cursor-pointer list-none items-center justify-between gap-3 px-4 py-3 [&::-webkit-details-marker]:hidden">
          <span className="grid gap-0.5">
            <span className="text-sm font-semibold">{t("title")}</span>
            {summary ? <span className="text-[13px] text-muted-foreground">{summary}</span> : null}
          </span>
          <ChevronDownIcon aria-hidden className="size-4 text-muted-foreground transition-transform group-open:rotate-180" />
        </summary>
        <div className="grid gap-5 border-t px-4 py-4">
          <PageList pages={pages} />
          {note}
        </div>
      </details>
    </aside>
  );
};

export const ManualModePanel = ({ className }: { className?: string }) => {
  const t = useTranslations("businessProfile.sources");
  return (
    <Alert variant="info" className={className}>
      <InfoIcon aria-hidden />
      <AlertDescription>{t("manual")}</AlertDescription>
    </Alert>
  );
};
