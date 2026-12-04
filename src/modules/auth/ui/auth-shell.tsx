import { getTranslations } from "next-intl/server";
import type { ReactNode } from "react";

import { LqitMark } from "@/components/shared/lqit-mark";

import { AuthBrandPanel } from "./auth-brand-panel";

interface Props {
  children: ReactNode;
}

/** Structural only: the (auth) layout handles the session. */
const AuthShell = async ({ children }: Props) => {
  const t = await getTranslations();

  return (
    <div className="flex min-h-dvh bg-background">
      <div className="flex min-w-0 flex-1 flex-col gap-7 px-4 py-5 sm:px-10 sm:py-7">
        <div className="flex items-center gap-2.5 font-display text-[17px] font-semibold tracking-[-0.01em]">
          <LqitMark className="size-7" />
          {t("app.name")}
        </div>

        <main id="contenu" className="grid flex-1 content-start justify-items-center lg:content-center">
          <div className="w-full max-w-[360px]">{children}</div>
        </main>

        <p className="text-[12.5px] text-muted-foreground">{t("auth.shell.footer")}</p>
      </div>

      <AuthBrandPanel />
    </div>
  );
};

export default AuthShell;
