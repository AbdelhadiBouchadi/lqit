import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";

import SearchesPlaceholderView from "@/modules/dashboard/ui/views/searches-placeholder-view";

export const generateMetadata = async (): Promise<Metadata> => {
  const t = await getTranslations("searches.list");
  return { title: t("metaTitle") };
};

/** Placeholder until 05-lead-searches: queryless, so a Server Component with no Suspense pair (docs/03-trpc.md §6.3). */
const SearchesPage = () => <SearchesPlaceholderView />;

export default SearchesPage;
