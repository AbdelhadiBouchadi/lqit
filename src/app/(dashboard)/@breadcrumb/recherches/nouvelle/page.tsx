import { getTranslations } from "next-intl/server";

import { Breadcrumbs } from "@/modules/dashboard/ui/breadcrumbs";
import { SEARCHES_PATH } from "@/modules/lead-searches/constants";

const NewSearchBreadcrumb = async () => {
  const t = await getTranslations();
  return <Breadcrumbs items={[{ label: t("dashboard.nav.searches"), href: SEARCHES_PATH }, { label: t("searches.new.title") }]} />;
};

export default NewSearchBreadcrumb;
