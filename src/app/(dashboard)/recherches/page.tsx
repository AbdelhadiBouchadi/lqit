import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { getTranslations } from "next-intl/server";

import { getSession } from "@/lib/auth";
import { AUTH_SIGN_IN_PATH } from "@/modules/auth/constants";
import SearchesPlaceholderView from "@/modules/dashboard/ui/views/searches-placeholder-view";

export const generateMetadata = async (): Promise<Metadata> => {
  const t = await getTranslations("searches.list");
  return { title: t("metaTitle") };
};

/** Placeholder until 05-lead-searches: queryless, so a Server Component with no Suspense pair (docs/03-trpc.md §6.3). */
const SearchesPage = async () => {
  // Tier 2b (docs/02-auth.md §3): the page closes itself, with or without proxy.ts.
  const session = await getSession();
  if (!session) redirect(AUTH_SIGN_IN_PATH);

  return <SearchesPlaceholderView />;
};

export default SearchesPage;
