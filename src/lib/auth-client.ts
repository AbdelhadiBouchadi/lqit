import { createAuthClient } from "better-auth/react";

/**
 * The browser's Better Auth client: sign-in, sign-up, sign-out and the shell's session hook, nothing else. All Lqit
 * data goes through tRPC (AGENTS.md §4 rule 1). No baseURL: the API is on the same origin (`/api/auth`).
 */
export const authClient = createAuthClient();
