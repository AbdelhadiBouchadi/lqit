"use client";

import { ChevronLeftIcon, ChevronRightIcon } from "lucide-react";
import { useTranslations } from "next-intl";

import { Button } from "@/components/ui/button";
import { Pagination, PaginationContent, PaginationItem } from "@/components/ui/pagination";
import { cn } from "@/lib/utils";
import { clampPage, getPageItems, getPageRange } from "@/lib/pagination";

interface Props {
  /** 1-based, from the URL (nuqs). */
  page: number;
  totalPages: number;
  onPageChange: (page: number) => void;
  /** With `pageSize` and `noun`: «1 à 10 sur 37 leads» on the left. */
  total?: number;
  pageSize?: number;
  /** Plural noun of the rows, already translated («leads»). */
  noun?: string;
  className?: string;
}

/** «1 à 10 sur 37 leads» on the left, numbered pages on the right. Stateless: the URL is the state. */
export const DataPagination = ({ page, totalPages, onPageChange, total, pageSize, noun, className }: Props) => {
  const t = useTranslations("common.pagination");
  const current = clampPage(page, totalPages);
  const range = total !== undefined && pageSize ? getPageRange({ page: current, pageSize, total }) : null;

  return (
    <div className={cn("flex flex-wrap items-center justify-between gap-3 text-[13.5px]", className)}>
      {range && total !== undefined ? (
        <p className="text-muted-foreground tabular-nums">
          {t("range", { from: range.from, to: range.to, total, noun: noun ?? "" })}
        </p>
      ) : (
        <span />
      )}
      {totalPages > 1 ? (
        <Pagination aria-label={t("label")} className="mx-0 w-auto justify-end">
          <PaginationContent className="gap-1">
            <PaginationItem>
              <Button
                variant="outline"
                size="icon-sm"
                disabled={current <= 1}
                onClick={() => onPageChange(current - 1)}
                aria-label={t("previous")}
              >
                <ChevronLeftIcon aria-hidden />
              </Button>
            </PaginationItem>
            {getPageItems(current, totalPages).map((item) =>
              typeof item === "number" ? (
                <PaginationItem key={item}>
                  <Button
                    variant="ghost"
                    size="icon-sm"
                    aria-label={t("page", { page: item })}
                    aria-current={item === current ? "page" : undefined}
                    onClick={() => onPageChange(item)}
                    className="tabular-nums aria-[current=page]:bg-accent aria-[current=page]:text-accent-foreground"
                  >
                    {item}
                  </Button>
                </PaginationItem>
              ) : (
                <PaginationItem key={item} aria-hidden className="flex size-7 items-center justify-center text-muted-foreground">
                  …
                </PaginationItem>
              ),
            )}
            <PaginationItem>
              <Button
                variant="outline"
                size="icon-sm"
                disabled={current >= totalPages}
                onClick={() => onPageChange(current + 1)}
                aria-label={t("next")}
              >
                <ChevronRightIcon aria-hidden />
              </Button>
            </PaginationItem>
          </PaginationContent>
        </Pagination>
      ) : null}
    </div>
  );
};
