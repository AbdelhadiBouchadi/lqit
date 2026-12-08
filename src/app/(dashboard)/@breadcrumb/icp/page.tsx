import { getTranslations } from "next-intl/server";

import { Breadcrumbs } from "@/modules/dashboard/ui/breadcrumbs";

const IcpsBreadcrumb = async () => {
  const t = await getTranslations("dashboard.nav");
  return <Breadcrumbs items={[{ label: t("icps") }]} />;
};

export default IcpsBreadcrumb;
