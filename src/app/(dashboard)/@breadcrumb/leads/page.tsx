import { getTranslations } from "next-intl/server";

import { Breadcrumbs } from "@/modules/dashboard/ui/breadcrumbs";

const LeadsBreadcrumb = async () => {
  const t = await getTranslations("dashboard.nav");
  return <Breadcrumbs items={[{ label: t("leads") }]} />;
};

export default LeadsBreadcrumb;
