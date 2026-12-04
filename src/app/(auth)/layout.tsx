import { redirect } from "next/navigation";

import { getSession } from "@/lib/auth";
import { AUTH_SUCCESS_REDIRECT } from "@/modules/auth/constants";
import AuthShell from "@/modules/auth/ui/auth-shell";

/**
 * proxy.ts only sees cookie presence and can't tell a valid session from a stale cookie, so the bounce for a
 * signed-in user happens here, where getSession is authoritative. One call covers every (auth) route.
 */
const AuthLayout = async ({ children }: LayoutProps<"/">) => {
  const session = await getSession();
  if (session) redirect(AUTH_SUCCESS_REDIRECT);

  return <AuthShell>{children}</AuthShell>;
};

export default AuthLayout;
