import { getTranslations } from "next-intl/server";

import { Breadcrumbs } from "@/modules/dashboard/ui/breadcrumbs";

const SystemBreadcrumb = async () => {
  const t = await getTranslations("system");
  return <Breadcrumbs items={[{ label: t("title") }]} />;
};

export default SystemBreadcrumb;
