import { toNextJsHandler } from "better-auth/next-js";

import { auth } from "@/lib/auth";

/** Better Auth's HTTP edge: sign-up, sign-in, sign-out and get-session for `authClient`. Checks its own caller. */
export const { GET, POST } = toNextJsHandler(auth);
