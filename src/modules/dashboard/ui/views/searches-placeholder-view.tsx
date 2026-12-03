import { PlusIcon, SearchIcon } from "lucide-react";
import Link from "next/link";
import { getTranslations } from "next-intl/server";

import { EmptyState } from "@/components/shared/empty-state";
import { PageHeader } from "@/components/shared/page-header";
import { Button } from "@/components/ui/button";

import { NEW_SEARCH_HREF, prefetchFor } from "../../constants";

/**
 * /recherches until 05-lead-searches builds the real list (and deletes this file): the page title and the
 * empty state, so the shell has a home to land on. Queryless, so a Server Component.
 */
const SearchesPlaceholderView = async () => {
  const t = await getTranslations();

  return (
    <>
      <PageHeader title={t("searches.list.title")} description={t("searches.list.description")} />
      <EmptyState
        icon={SearchIcon}
        title={t("searches.list.emptyTitle")}
        description={t("searches.list.emptyDescription")}
        action={
          <Button nativeButton={false} render={<Link href={NEW_SEARCH_HREF} prefetch={prefetchFor(NEW_SEARCH_HREF)} />}>
            <PlusIcon data-icon="inline-start" aria-hidden />
            {t("dashboard.nav.newSearch")}
          </Button>
        }
      />
    </>
  );
};

export default SearchesPlaceholderView;
