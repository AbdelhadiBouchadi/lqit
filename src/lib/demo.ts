import "server-only";

import { TRPCError } from "@trpc/server";

import { env } from "@/env";

export const DEMO_READ_ONLY_KEY = "errors.demo.readOnlyAction";

// both e-mails count: a deploy that sets only the public one must still get a guarded demo
const demoEmails = () =>
  [env.DEMO_ACCOUNT_EMAIL, env.NEXT_PUBLIC_DEMO_ACCOUNT_EMAIL].flatMap((email) => (email ? [email.trim().toLowerCase()] : []));

export const isDemoUser = (user: { email: string } | null | undefined) =>
  !!user && demoEmails().includes(user.email.trim().toLowerCase());

// first line of every procedure that spends a free amount or drives a live browser, before any claim
export const assertNotDemo = (user: { email: string }) => {
  if (isDemoUser(user)) throw new TRPCError({ code: "FORBIDDEN", message: DEMO_READ_ONLY_KEY });
};
