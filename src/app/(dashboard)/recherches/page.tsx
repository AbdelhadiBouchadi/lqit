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

/** Placeholder until the searches list exists. No query, so no Suspense pair. */
const SearchesPage = async () => {
  // the page checks the session itself, with or without proxy.ts
  const session = await getSession();
  if (!session) redirect(AUTH_SIGN_IN_PATH);

  return <SearchesPlaceholderView />;
};

export default SearchesPage;
