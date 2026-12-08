import { getTranslations } from "next-intl/server";

import { Breadcrumbs } from "@/modules/dashboard/ui/breadcrumbs";

const CompanyBreadcrumb = async () => {
  const t = await getTranslations("dashboard.nav");
  return <Breadcrumbs items={[{ label: t("company") }]} />;
};

export default CompanyBreadcrumb;
