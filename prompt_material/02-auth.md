# 02-auth — Better Auth, sign-in, sign-up, protected shell

**Branch:** `feat/02-auth` (fixes: `fix/02-auth`) · **Prompt file:** `02-auth.md` · **Depends on:** `01-design-system` and `fix/01-theme` · **Next:** `03-business-profile`

## 0. Before the agent starts (the human does this)

1. `01-design-system` merged, CI green. `git switch -c feat/02-auth` from `main`.
2. Add to `.env.local` (the agent may not read it): `BETTER_AUTH_SECRET` (`openssl rand -base64 32`), `BETTER_AUTH_URL=http://localhost:3000`. Add the same two to Vercel (with the `*.vercel.app` URL) and to the GitHub repository secrets for CI.

## 1. Goal

Open sign-up and sign-in with e-mail and password (Better Auth), the `(auth)` screens exactly as designed, `proxy.ts`, a session-aware `protectedProcedure`, and the dashboard shell's user menu with «Se déconnecter». After this branch every `(dashboard)` page requires a session.

## 2. Read first

`AGENTS.md`, `docs/02-auth.md` (the contract), `docs/03-trpc.md` §1 and §6, `docs/04-slice.md` §6, `docs/08-i18n.md` §5, `docs/01-database.md`, `docs/07-testing.md`. Designs: `prompt_material/02-auth/` (PNGs + `screens.md`) and the «Connexion et inscription» section of `design/lqit-screens-v1.html`.

**Context7 / installed-docs checks** (state which you checked): Better Auth 1.7 Next.js integration, `drizzleAdapter`, `nextCookies`, `getSessionCookie`, the error codes returned by `signIn.email` / `signUp.email`, the CLI (`auth` package) `generate`; Next.js 16 `proxy.ts`; Base UI `InputGroup`.

**Built in `01-design-system`, use as is** (`docs/06-ui.md` §9): confirmations through `useConfirm` (`if (await confirm()) …`) and every modal through `ResponsiveDialog`; lists through the shared `DataTable` (TanStack Table **v9**, row selection only: sorting, filtering and paging stay server-side in the URL); `PageHeader`, `EmptyState`/`ErrorState`/`LoadingState`, `ScoreBadge`, `FoundMarker`, `Stat`, `RelativeTime`, `OsmAttribution`, `CommandSelect`. Don't rebuild any of them.

**Shell and routes for this branch:** wire `nav-user`'s `onSignOut` prop to `useSignOut()` and pass the session's name and e-mail. The menu already holds the «Thème» group from `fix/01-theme`: keep it above «Se déconnecter», and remove the temporary theme card from `/systeme` if the menu now covers it (keep it if `/systeme` still renders without a session). `/connexion` and `/inscription` are in `(auth)`, outside the shell: no breadcrumb page, nothing to remove from `UNBUILT_ROUTES`. `/systeme` is dev-only through `env.NODE_ENV` (already in `src/env.ts`); keep it that way when adding the session check.

## 3. What the approved design changes in `docs/02-auth.md`

Declared here so nobody follows an old line by mistake. `docs/02-auth.md` was updated to match on 3 December 2026; this table says what changed:

| Doc said                                  | Approved design                                                                                                          | Do                                                                                                                                                                                                       |
| ----------------------------------------- | ------------------------------------------------------------------------------------------------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `SignInView` is a centred `max-w-sm` Card | Split screen: form column left (lockup top-left, footer line bottom-left), cobalt brand panel right, hidden under 1024px | Build the split layout in `AuthShell`                                                                                                                                                                    |
| Wrong credentials ⇒ toast                 | Message under the form, password field cleared and refocused, placeholder «Saisissez à nouveau»                          | Inline `Alert` (destructive) above the submit button; `form.resetField("password")` + `setFocus`                                                                                                         |
| «Déjà inscrit ? Se connecter»             | «Déjà un compte ? Se connecter»                                                                                          | Use the design copy                                                                                                                                                                                      |
| `AUTH_SUCCESS_REDIRECT` unspecified       | `/recherches` after sign-in; **`/bienvenue` after sign-up**                                                              | Two constants: `AUTH_SUCCESS_REDIRECT = "/recherches"`, `AUTH_SIGN_UP_REDIRECT = "/bienvenue"`. `/bienvenue` arrives in `03`; until then sign-up goes to `/recherches` and a `TODO(03)` comment marks it |
| Matcher `/profil/:path*`                  | Route is `/entreprise`                                                                                                   | Matcher: `/recherches/:path*`, `/leads/:path*`, `/icp/:path*`, `/entreprise/:path*`, `/bienvenue/:path*`, `/systeme`                                                                                     |

The «Explorer la démo, sans compte» button and its «ou» divider are **not** built here: they arrive with the demo account in `07-demo-and-limits`. No «Mot de passe oublié ?» link in v1 (no e-mail sending, zero-cost rule).

## 4. Build

| Area        | Files                                                                             | Spec                                                                                                                                                                                                                                                                                                                                                                                                                                                                |
| ----------- | --------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Env         | `src/env.ts`, `.env.example`                                                      | `BETTER_AUTH_SECRET` (min 32), `BETTER_AUTH_URL` (url)                                                                                                                                                                                                                                                                                                                                                                                                              |
| Schema      | `src/database/schema.ts` + migration                                              | Better Auth tables through its CLI, then `pnpm db:generate`, read the SQL, `pnpm db:migrate`. **Never push**                                                                                                                                                                                                                                                                                                                                                        |
| Server      | `src/lib/auth.ts`, `src/app/api/auth/[...all]/route.ts`, `src/lib/auth-client.ts` | `docs/02-auth.md` §1. Password min 8, max 128                                                                                                                                                                                                                                                                                                                                                                                                                       |
| tRPC        | `src/trpc/init.ts`                                                                | Context reads the session; `protectedProcedure` as `docs/02-auth.md` §2                                                                                                                                                                                                                                                                                                                                                                                             |
| Proxy       | `src/proxy.ts`                                                                    | `docs/02-auth.md` §4 with the matcher from §3 above                                                                                                                                                                                                                                                                                                                                                                                                                 |
| Slice       | `src/modules/auth/`                                                               | `docs/02-auth.md` §5: constants, `errors.ts`, schemas (`signInSchema`, `signUpSchema` with `name` 1–80, e-mail, password 8–128, all messages are keys), `use-sign-out.ts`, `auth-shell.tsx`, `password-field.tsx`, `sign-in-form.tsx`, `sign-up-form.tsx`, views                                                                                                                                                                                                    |
| Brand panel | `src/modules/auth/ui/auth-brand-panel.tsx`                                        | Server Component. «لقيت» in Alexandria (white 60% opacity), a 7×6 grid of translucent tiles with one citron tile, a sample lead card overlapping it («Café Bloom», «Maârif, Casablanca», found marker + «Nouveau», `ScoreBadge` 91), tagline «Trouvez les entreprises marocaines qui ont besoin de ce que vous vendez.» Decorative: `aria-hidden` on the grid and card, the tagline stays readable. Respect `prefers-reduced-motion` if you add any entrance motion |
| Routes      | `src/app/(auth)/layout.tsx`, `connexion/page.tsx`, `inscription/page.tsx`         | `docs/02-auth.md` §5.1. `generateMetadata` titles «Connexion», «Inscription»                                                                                                                                                                                                                                                                                                                                                                                        |
| Shell       | `src/app/(dashboard)/layout.tsx`, `modules/dashboard/ui/nav-user.tsx`             | Layout reads the session only to decide shell prefetches (none yet). `NavUser` gets name/e-mail from `authClient.useSession()` and initials from the name; menu: «Se déconnecter» → `useSignOut()`                                                                                                                                                                                                                                                                  |
| Pages       | every `(dashboard)` page                                                          | Session check + `redirect(AUTH_SIGN_IN_PATH)` (`docs/03-trpc.md` §6.1), including `/recherches` placeholder and `/systeme`                                                                                                                                                                                                                                                                                                                                          |

Sign-up form: «Nom», «E-mail», «Mot de passe» with the hint «8 caractères minimum.», submit «Créer mon compte», title «Créer votre compte», description «Gratuit, sans carte bancaire. Vous décrirez votre entreprise juste après.», label above the card «Inscription». Sign-in: title «Bon retour», description «Connectez-vous pour retrouver vos recherches et vos leads.», submit «Se connecter», footer «Pas encore de compte ? Créer un compte», bottom-left line «Données d'entreprises publiques uniquement.»

Pending state: submit disabled with a spinner, **all fields disabled** (design: «champs verrouillés»), held until navigation completes (`docs/02-auth.md` §5.3).

## 5. Must NOT

No roles, no e-mail verification, no password reset, no OAuth providers, no organization plugin, no demo account (that's `07`), no hard-coded strings, no `error.message` rendered.

## 6. Acceptance

**Agent checks** (paste the summary)

1. `pnpm typecheck`, `pnpm lint`, `pnpm test`, `pnpm build`, `pnpm test:e2e` clean.
2. Unit: `getAuthErrorMessageKey` for each mapped code, unknown code, status 0/undefined; `signUpSchema` rejects a 7-char password with the key `validation.passwordTooShort`.
3. E2E: visiting `/recherches` without a cookie lands on `/connexion`; sign-up with a fresh e-mail lands on `/recherches` (until `03`); sign-out returns to `/connexion`; wrong password shows the inline message and empties the password field; a signed-in user opening `/connexion` is sent to `/recherches`. Tests needing the database skip cleanly without the Neon secret.
4. Migration generated, read and applied to `dev`; listed for Abdelhadi to commit together with `schema.ts`; `pnpm db:check` clean.

**Only the human can check**

1. Screens match `sign-in.png`, `sign-up.png`, `sign-in-error.png`, `sign-in-mobile.png` (brand panel hidden on mobile).
2. Deleting `src/proxy.ts` locally still keeps every page and procedure closed (pages redirect, procedures throw `UNAUTHORIZED`).
3. Password managers offer to save and fill (autocomplete attributes).
4. The Vercel preview signs up and in on `*.vercel.app`.

## 7. Hand-off to Abdelhadi (he does all version control)

Never run a git or gh write command (the hook blocks them; AGENTS.md §4 rule 10). When the done checklist passes, **stop and tell Abdelhadi the branch is ready to commit**, with:

1. `git status --short` and `git diff --stat` output.
2. The changed files grouped into the commits below, each with its suggested message (migrations always in the same commit as `schema.ts`).
3. The done checklist as Markdown, ready to paste into his PR description.

Abdelhadi stages, commits, pushes, opens the PR and merges himself.

Suggested commit messages: `feat(db): better auth tables` → `feat(auth): server, client and proxy` → `feat(auth): sign-in and sign-up screens` → `feat(dashboard): user menu and sign-out`.
