# 02 — Auth and the network boundary

Better Auth arrives in branch `02-auth`. Until then `protectedProcedure` exists in `src/trpc/init.ts` but nothing calls it. Check Better Auth's current docs with Context7 when that branch starts; the shapes below are the contract, not a copy-paste. The structure follows DentaFlow's auth slice, adapted to Lqit: **anyone can sign up and sign in**, there are no roles and no deactivation.

## 1. Server instance

```ts
// src/lib/auth.ts
import "server-only";

import { betterAuth } from "better-auth";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import { nextCookies } from "better-auth/next-js";

import { db } from "@/database";
import * as schema from "@/database/schema";
import { env } from "@/env";

export const auth = betterAuth({
  secret: env.BETTER_AUTH_SECRET,
  baseURL: env.BETTER_AUTH_URL,
  emailAndPassword: {
    enabled: true, // open sign-up; no email verification in v1 (no free email provider, docs/11-zero-cost.md)
  },
  database: drizzleAdapter(db, { provider: "pg", schema: { ...schema } }),
  plugins: [nextCookies()], // MUST be last
});
```

- **Read the session through `getSession()`**, exported by `src/lib/auth.ts` next to `auth`: `cache(async () => auth.api.getSession({ headers: await headers() }))`. The `(auth)` layout, the pages and the tRPC context all call it, and `cache()` makes it one database lookup per request however many of them run (added in `02-auth`).
- Better Auth's tables (`user`, `session`, `account`, `verification`) go in `schema.ts` through its CLI (`pnpm dlx auth@<pinned> generate`), then **a normal Drizzle migration**. The CLI never migrates the database itself.
- No `role`, no `isActive`, no `disableSignUp`, no session `databaseHooks`: those are DentaFlow's staff-only rules. If a user field is ever added, it's a column in `schema.ts` + a migration, `input: false` if the user must not set it, and the client then needs `inferAdditionalFields<typeof auth>()`.
- No organization, multi-session or billing plugins.

```ts
// src/app/api/auth/[...all]/route.ts
import { toNextJsHandler } from "better-auth/next-js";
import { auth } from "@/lib/auth";

export const { GET, POST } = toNextJsHandler(auth);
```

```ts
// src/lib/auth-client.ts
import { createAuthClient } from "better-auth/react";

// Sign-in, sign-up, sign-out and the session hook in the shell — nothing else.
// All Lqit data goes through tRPC.
export const authClient = createAuthClient();
```

## 2. Procedure tiers

```ts
// src/trpc/init.ts (excerpt — full file in 03-trpc.md)
export const baseProcedure = t.procedure;

export const protectedProcedure = baseProcedure.use(async ({ ctx, next }) => {
  if (!ctx.session) {
    throw new TRPCError({ code: "UNAUTHORIZED", message: "errors.auth.sessionExpired" });
  }
  return next({ ctx: { ...ctx, auth: ctx.session } });
});
```

- **Only two tiers.** No `premiumProcedure` (the app is free) and no `adminProcedure` (no roles). Daily run caps and the demo's no-live-runs rule are checked **inside** `leadSearches.create`, not as a tier (`docs/05-ai-agent.md` §7).
- Middleware only adds to `ctx`. It throws `TRPCError` with a real `code` and a **message key** (`docs/08-i18n.md` §5).
- `baseProcedure` is for genuinely public data only. Nothing in v1 qualifies.

## 3. Where the session is read

| Tier | Location | Trust | Purpose |
| --- | --- | --- | --- |
| 1 | `src/proxy.ts` | **Untrusted**, cookie presence only | Send a visitor with no cookie to `/connexion` before rendering |
| 2a | `(auth)/layout.tsx` | Trusted (`auth.api.getSession`) | Send an already signed-in user from `/connexion` or `/inscription` to `AUTH_SUCCESS_REDIRECT` |
| 2b | Each protected page | Trusted | `redirect(AUTH_SIGN_IN_PATH)` when there's no session, and decide what to prefetch |
| 3 | `protectedProcedure` | **Authoritative** | Every read and write |

Tiers 1 and 2 are UX. Tier 3 is security. **Deleting `proxy.ts` must not open a single hole.** The `(dashboard)` layout may read the session too, but only to decide whether to prefetch the shell's protected queries (`docs/03-trpc.md` §6.2); it never redirects.

## 4. `proxy.ts`, not `middleware.ts`

```ts
// src/proxy.ts
import { NextResponse, type NextRequest } from "next/server";
import { getSessionCookie } from "better-auth/cookies";

import { AUTH_SIGN_IN_PATH } from "@/modules/auth/constants";

/**
 * Routes reachable without a session cookie because they authenticate
 * THEMSELVES (a cron secret, a webhook signature). Exact paths, never a
 * prefix. Empty in v1: Trigger.dev tasks write to Neon directly and never
 * call the app, and the demo signs in like any account. A path goes in only
 * when its route exists and checks its own caller.
 */
export const SELF_AUTHENTICATED_PATHS: readonly string[] = [];

export function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;
  if (SELF_AUTHENTICATED_PATHS.includes(pathname)) return NextResponse.next();

  // OPTIMISTIC ONLY — cookie presence, not validity. Never a security control.
  // It never bounces a signed-in user away from /connexion: with a stale
  // cookie that would loop. The (auth) layout does that with a real session.
  if (!getSessionCookie(request)) {
    return NextResponse.redirect(new URL(AUTH_SIGN_IN_PATH, request.url));
  }
  return NextResponse.next();
}

// Keep the matcher narrow — a matched route costs a Node invocation.
// /connexion and /inscription are absent: the proxy has nothing to do there.
// /api/* is absent: tRPC procedures and Better Auth's handler check the caller.
export const config = {
  matcher: ["/recherches/:path*", "/leads/:path*", "/icp/:path*", "/entreprise/:path*", "/bienvenue/:path*", "/systeme"],
};
```

1. Presence only: no database, no `getSession`. It runs on Node in Next 16 and must stay cheap.
2. Final route segments come from the screen designs; the branch that adds a route adds it to the matcher.
3. If the cookie name is customised in `auth.ts`, pass the same config to `getSessionCookie()`.
4. The hook blocks creating `middleware.ts`.

## 5. The auth slice: `src/modules/auth/`

```
src/modules/auth/
├── constants.ts          AUTH_SIGN_IN_PATH, AUTH_SIGN_UP_PATH, AUTH_SUCCESS_REDIRECT, AUTH_SIGN_UP_REDIRECT, AUTH_SIGN_OUT_REDIRECT,
│                         PASSWORD_MIN/MAX_LENGTH, NAME_MAX_LENGTH, AUTH_ERROR_MESSAGE_KEYS. Pure: proxy.ts imports it
├── errors.ts             getAuthErrorMessageKey(code, status) — pure, unit-tested
├── schemas.ts            signInSchema, signUpSchema (+ SignInValues, SignUpValues)
├── hooks/use-sign-out.ts the one sign-out path
└── ui/
    ├── auth-shell.tsx        Server Component: lockup, form column, footer line, brand panel (split screen)
    ├── auth-brand-panel.tsx  Server Component: the cobalt panel, a `.light` island, hidden under 1024px
    ├── auth-form-alert.tsx   the inline error slot above the submit button
    ├── auth-switch-link.tsx  «Pas encore de compte ? Créer un compte» / «Déjà un compte ? Se connecter»
    ├── password-field.tsx
    ├── sign-in-form.tsx  "use client"
    ├── sign-up-form.tsx  "use client"
    └── views/
        ├── sign-in-view.tsx   Server Component (no query ⇒ no Loading/Error pair)
        └── sign-up-view.tsx   Server Component
```

### 5.1 Routes

```tsx
// src/app/(auth)/layout.tsx
import { redirect } from "next/navigation";

import { getSession } from "@/lib/auth";
import { AUTH_SUCCESS_REDIRECT } from "@/modules/auth/constants";
import AuthShell from "@/modules/auth/ui/auth-shell";

/**
 * Tier 2a (§3): proxy.ts only sees cookie presence and can't tell a valid
 * session from a stale cookie, so the bounce for an already signed-in user
 * happens here, where getSession is authoritative. One call covers every
 * (auth) route.
 */
const AuthLayout = async ({ children }: LayoutProps<"/">) => {
  const session = await getSession();
  if (session) redirect(AUTH_SUCCESS_REDIRECT);

  return <AuthShell>{children}</AuthShell>;
};

export default AuthLayout;
```

```tsx
// src/app/(auth)/connexion/page.tsx  (inscription/page.tsx is the same with SignUpView)
import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";

import SignInView from "@/modules/auth/ui/views/sign-in-view";

export const generateMetadata = async (): Promise<Metadata> => {
  const t = await getTranslations("auth.signIn");
  return { title: t("metaTitle") };
};

const ConnexionPage = () => {
  return <SignInView />;
};

export default ConnexionPage;
```

### 5.2 Views and shell

`SignInView` / `SignUpView` are **Server Components**: a shadcn `Card` with title and description (`getTranslations`), the form inside, and a link to the other page («Pas encore de compte ? Créer un compte» / «Déjà un compte ? Se connecter»). **Approved layout (3 Dec 2026) replaces the centred Card:** split screen with a cobalt brand panel and an inline error message; see `prompt_material/02-auth.md` §3. Only the form is a client component. No Loading/Error pair: nothing suspends. `AuthShell` is a Server Component in the slice (not JSX in the layout file): the Lqit lockup from `brand/`, a centred `max-w-sm` column, and a muted footer line.

### 5.3 Forms

```tsx
"use client";
// sign-in-form.tsx — the pattern; sign-up adds `name` and uses autoComplete="new-password"
export const SignInForm = () => {
  const router = useRouter();
  const t = useTranslations("auth.signIn");
  const tm = useTranslations();

  // Not react-hook-form's `isSubmitting`: that flips back to false when the
  // request resolves, while the navigation is still in flight. Cleared only on
  // the error path, where the user stays on this screen.
  const [isPending, setIsPending] = useState(false);

  const form = useForm<SignInValues>({
    resolver: zodResolver(signInSchema),
    defaultValues: { email: "", password: "" },
  });

  const onSubmit = async (values: SignInValues) => {
    setIsPending(true);
    const { error } = await authClient.signIn.email(values);
    if (error) {
      setIsPending(false);
      toast.error(tm(getAuthErrorMessageKey(error.code, error.status)));
      return;
    }
    router.push(AUTH_SUCCESS_REDIRECT);
    // The cookie exists only after the response above, so Server Components
    // rendered before it still think we're signed out: drop that payload.
    router.refresh();
  };

  return (
    <form onSubmit={form.handleSubmit(onSubmit)} noValidate>
      <FieldGroup>
        <Controller
          control={form.control}
          name="email"
          render={({ field, fieldState }) => (
            <Field data-invalid={fieldState.invalid}>
              <FieldLabel htmlFor={field.name}>{t("email")}</FieldLabel>
              <Input {...field} id={field.name} type="email" inputMode="email" autoComplete="email"
                autoFocus disabled={isPending} aria-invalid={fieldState.invalid} placeholder={t("emailPlaceholder")} />
              {fieldState.invalid && <FieldError errors={[fieldState.error]} />}
            </Field>
          )}
        />
        <PasswordField control={form.control} name="password" label={t("password")}
          autoComplete="current-password" disabled={isPending} />
        <Button type="submit" size="lg" disabled={isPending} className="w-full">
          {isPending ? (<><Spinner aria-label={t("submitting")} />{t("submitting")}</>) : t("submit")}
        </Button>
      </FieldGroup>
    </form>
  );
};
```

`FieldError` here is the project's wrapper that translates Zod message keys (`docs/08-i18n.md` §5).

### 5.4 `PasswordField`

Generic `PasswordField<TValues extends FieldValues>({ control, name, label, autoComplete, disabled })` in `modules/auth/ui/` (only this slice uses it). `name: FieldPath<TValues>` so a typo is a compile error. `autoComplete: "current-password" | "new-password"`. A show/hide toggle through `InputGroup` + `InputGroupButton` with a translated `aria-label`, `Controller` + `Field` inside.

### 5.5 Errors: `getAuthErrorMessageKey`

```ts
// src/modules/auth/errors.ts — pure, no better-auth/react import, covered by Vitest
/**
 * Better Auth error code → message key. The only translation point for auth
 * errors. Never render error.message: it's English.
 */
export const getAuthErrorMessageKey = (code?: string | null, status?: number | null) => {
  if (code && code in AUTH_ERROR_MESSAGE_KEYS) return AUTH_ERROR_MESSAGE_KEYS[code];
  // No HTTP status: the request never reached the server — a connection problem.
  if (status === undefined || status === null || status === 0) return "auth.errors.network";
  return "auth.errors.default";
};
```

Map at least: invalid email or password, user already exists (sign-up), password too short / too long, too many requests. Check the exact codes Better Auth 1.7 returns with Context7.

### 5.6 `useSignOut`

One hook, `modules/auth/hooks/use-sign-out.ts`, used by every «Se déconnecter» control:

- returns `{ signOut, isSigningOut }`;
- ignores a second call while one is in flight (a menu item can fire twice);
- `authClient.signOut({ fetchOptions: { onSuccess, onError } })`: on success, `queryClient.clear()` (the next account on this browser must not see this one's cached queries), `router.replace(AUTH_SIGN_OUT_REDIRECT)` (a client navigation, so the toast survives; **no** `router.refresh()`, which cancels the navigation in Next 16.4, and `/connexion` is dynamic anyway), toast `auth.signOut.success`, and **never** clear `isSigningOut` (the item keeps spinning during navigation); on error, clear it and toast the mapped key;
- `try/catch` around it: a rejection means a network failure ⇒ clear the flag, toast `auth.errors.network`.

## 6. Demo account (branch `07-demo-and-limits`)

A seeded user with finished runs. Visitors sign in to it from the «Explorer la démo, sans compte» button on `/connexion`, through the normal `authClient.signIn.email` flow (no proxy or route exception). It reads like any user (scoped by its own `userId`) but **cannot start live runs**: `leadSearches.create` refuses with a French message inviting the visitor to create their own account. Real accounts have daily run caps (`docs/05-ai-agent.md` §7).
