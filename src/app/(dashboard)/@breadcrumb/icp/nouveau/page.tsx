import { getTranslations } from "next-intl/server";

import { Breadcrumbs } from "@/modules/dashboard/ui/breadcrumbs";
import { ICP_LIST_PATH } from "@/modules/icps/constants";

const NewIcpBreadcrumb = async () => {
  const t = await getTranslations();
  return <Breadcrumbs items={[{ label: t("dashboard.nav.icps"), href: ICP_LIST_PATH }, { label: t("icps.detail.newTitle") }]} />;
};

export default NewIcpBreadcrumb;
