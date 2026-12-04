import { createAuthClient } from "better-auth/react";

/** Auth calls only: app data goes through tRPC. No baseURL, the API is on the same origin (`/api/auth`). */
export const authClient = createAuthClient();
