import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";

import SignUpView from "@/modules/auth/ui/views/sign-up-view";

export const generateMetadata = async (): Promise<Metadata> => {
  const t = await getTranslations("auth.signUp");
  return { title: t("metaTitle") };
};

/** The (auth) layout already sent a signed-in user away; nothing to read or prefetch here. */
const InscriptionPage = () => <SignUpView />;

export default InscriptionPage;
