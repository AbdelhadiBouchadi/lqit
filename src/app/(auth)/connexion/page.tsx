import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";

import SignInView from "@/modules/auth/ui/views/sign-in-view";

export const generateMetadata = async (): Promise<Metadata> => {
  const t = await getTranslations("auth.signIn");
  return { title: t("metaTitle") };
};

/** The (auth) layout already sent a signed-in user away; nothing to read or prefetch here. */
const ConnexionPage = () => <SignInView />;

export default ConnexionPage;
