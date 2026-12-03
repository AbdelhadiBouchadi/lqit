import type { Route } from "next";
import Link from "next/link";
import { useTranslations } from "next-intl";
import { Fragment, type ReactNode } from "react";

import {
  Breadcrumb,
  BreadcrumbItem,
  BreadcrumbLink,
  BreadcrumbList,
  BreadcrumbPage,
  BreadcrumbSeparator,
} from "@/components/ui/breadcrumb";

export interface BreadcrumbEntry {
  /** A translated label, or a detail crumb component from the owning slice (it reads the prefetched getOne). */
  label: ReactNode;
  /** Omitted on the last crumb (the current page). */
  href?: Route;
}

interface Props {
  items: readonly BreadcrumbEntry[];
}

/**
 * The header's trail («Recherches › Cafés à emporter, Casablanca»). Rendered by the `@breadcrumb` parallel route:
 * one thin page per route under src/app/(dashboard)/@breadcrumb/.
 */
export const Breadcrumbs = ({ items }: Props) => {
  const t = useTranslations("common.a11y");

  return (
    <Breadcrumb aria-label={t("breadcrumb")} className="min-w-0">
      <BreadcrumbList className="flex-nowrap gap-1.5 text-[13.5px] sm:gap-1.5">
        {items.map((item, index) => {
          const isLast = index === items.length - 1;
          return (
            <Fragment key={index}>
              <BreadcrumbItem className={isLast ? "min-w-0" : "hidden shrink-0 sm:inline-flex"}>
                {isLast || !item.href ? (
                  <BreadcrumbPage className="truncate font-medium">{item.label}</BreadcrumbPage>
                ) : (
                  <BreadcrumbLink render={<Link href={item.href} />}>{item.label}</BreadcrumbLink>
                )}
              </BreadcrumbItem>
              {isLast ? null : <BreadcrumbSeparator className="hidden sm:inline-flex" />}
            </Fragment>
          );
        })}
      </BreadcrumbList>
    </Breadcrumb>
  );
};
