import { getTranslations } from "next-intl/server";

import { Breadcrumbs } from "@/modules/dashboard/ui/breadcrumbs";

const SearchesBreadcrumb = async () => {
  const t = await getTranslations("dashboard.nav");
  return <Breadcrumbs items={[{ label: t("searches") }]} />;
};

export default SearchesBreadcrumb;
