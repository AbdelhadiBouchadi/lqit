# 01-theme — light, dark and system themes with next-themes

**Branch:** `fix/01-theme` · **Prompt file:** `01-theme.md` · **Fixes:** `feat/01-design-system` (dark tokens exist, nothing switches them) · **Depends on:** `feat/01-design-system` merged · **Next:** `feat/02-auth`

## 0. Before the agent starts (the human does this)

1. `feat/01-design-system` merged into `main`, CI green.
2. `git switch main && git pull && git switch -c fix/01-theme`.

## 1. Goal

`01-design-system` shipped the `.dark` tokens in `globals.css` and `next-themes` (installed for `sonner`), but no provider and no switch: the app is always light and `useTheme()` in the toaster reads nothing. This branch adds the theme provider the way shadcn documents it, mounts it correctly in the root layout, gives the user a **Clair / Sombre / Système** choice, and proves there is no flash and no hydration warning. Default: follow the system.

## 2. Read first

`AGENTS.md`, `docs/06-ui.md` (§2, §6, §9), `docs/03-trpc.md` §6.3, `docs/08-i18n.md`, `docs/07-testing.md`. No new screen design: see `prompt_material/01-theme/screens.md` (one short note).

**Context7 / installed-docs checks required** (state which you checked):

- shadcn's **Next.js dark mode** page (`ui.shadcn.com/docs/dark-mode/next`) for the current `theme-provider.tsx` and layout snippet.
- `next-themes` **at the installed version** (`node_modules/next-themes/package.json`, its README / `dist/index.d.ts`): `ThemeProvider` props (`attribute`, `defaultTheme`, `enableSystem`, `disableTransitionOnChange`, `storageKey`, `themes`), `useTheme` return values (`theme`, `resolvedTheme`, `setTheme`, `systemTheme`).
- Base UI **Menu** radio items in the shadcn base registry (`DropdownMenuRadioGroup` / `DropdownMenuRadioItem` as generated in `src/components/ui/dropdown-menu.tsx`, or the Base UI `Menu.RadioGroup` / `Menu.RadioItem` they wrap).
- Tailwind v4 `@custom-variant dark` in `globals.css` (it must target the `.dark` class, not the media query).

## 3. Build

| Area             | Files                                                                                   | Spec                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                               |
| ---------------- | --------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Provider         | `src/components/providers/theme-provider.tsx`                                           | `"use client"`. Thin wrapper, as in the shadcn docs: `import { ThemeProvider as NextThemesProvider } from "next-themes"`; `export const ThemeProvider = ({ children, ...props }: ComponentProps<typeof NextThemesProvider>) => <NextThemesProvider {...props}>{children}</NextThemesProvider>;` (named arrow export, `docs/03-trpc.md` §6.3 rule 10; `ComponentProps` imported as a type from `react`). No logic in it                                                                                                                                                                             |
| Root layout      | `src/app/layout.tsx`                                                                    | `<html lang="fr" suppressHydrationWarning className={fontVariables}>` (the attribute only silences the class next-themes adds before hydration; it applies to `<html>` alone, one level deep). Inside `<body>`, **`ThemeProvider` is the outermost provider**: `ThemeProvider attribute="class" defaultTheme="system" enableSystem disableTransitionOnChange` > `NextIntlClientProvider` > `NuqsAdapter` > `TRPCReactProvider` > `TooltipProvider` > `{children}` + the toaster. It wraps everything so the toaster and every portal can read the theme. Keep the existing order of the other four |
| Tokens check     | `src/app/globals.css`                                                                   | `@custom-variant dark (&:is(.dark *));` present (shadcn default). `:root` and `.dark` both define every token, including `--found`, `--success`, `--warning`, `--sidebar-*`. Add `color-scheme: light` on `:root` and `color-scheme: dark` on `.dark` so native controls and scrollbars follow. Don't change any colour value: they are the approved board's                                                                                                                                                                                                                                       |
| Toaster          | `src/components/shared/app-toaster.tsx` (and `components/ui/sonner.tsx` only if needed) | Reads `useTheme()` and passes `theme` (`"light" \| "dark" \| "system"`) to Sonner, defaulting to `"system"`. Toasts must follow the switch live. If the generated `sonner.tsx` already does this, leave it and say so                                                                                                                                                                                                                                                                                                                                                                              |
| Switch           | `src/modules/dashboard/ui/theme-menu.tsx`, used in `nav-user.tsx`                       | A labelled group «Thème» in the user menu with `DropdownMenuRadioGroup` (value = `theme`) and three radio items: **Clair** (`light`, sun icon), **Sombre** (`dark`, moon icon), **Système** (`system`, monitor icon); `onValueChange` → `setTheme`. **Hydration:** `theme` is `undefined` on the server; render the group's value only once mounted, using a `useIsClient()` hook built on `useSyncExternalStore` (lint forbids setState in an effect, `docs/06-ui.md` §9). Before mount, no item is checked                                                                                       |
| Before `02-auth` | `src/app/(dashboard)/systeme/page.tsx` (dev-only)                                       | The user menu isn't rendered without a session yet, so `/systeme` also shows the same `ThemeMenu` group (in a small card «Thème») to test the switch. After `02-auth`, the user menu is the only place in the app                                                                                                                                                                                                                                                                                                                                                                                  |
| Copy             | `src/messages/fr.json`                                                                  | `dashboard.theme.label` «Thème», `.light` «Clair», `.dark` «Sombre», `.system` «Système». No-break spaces where French needs them                                                                                                                                                                                                                                                                                                                                                                                                                                                                  |
| Auth pages       | —                                                                                       | `/connexion` and `/inscription` (from `02`) get the theme automatically (the provider is in the root layout). No switch there                                                                                                                                                                                                                                                                                                                                                                                                                                                                      |

**Don'ts:** no custom inline script or cookie for the theme (next-themes injects its own blocking script; a second one causes the flash it prevents), no `resolvedTheme` checks in Server Components, no hard-coded `dark:` colours outside tokens, no Radix, no `forcedTheme` except where a test needs it.

**Known risk to check:** some React 19 + Next 16 versions log «Encountered a script tag while rendering React component…» in dev for next-themes' script. If you see it with the installed versions, check the next-themes changelog / issues through Context7 for the fix (a newer patch, or the documented workaround), and **stop and say what you found** rather than suppressing console errors or patching the package.

## 4. Tests

- **Unit:** none required (no pure logic); `useIsClient` is tested if you put it in `src/hooks/`.
- **E2E** (`e2e/theme.spec.ts`, Chromium):
  1. `page.emulateMedia({ colorScheme: "dark" })` then load `/recherches`: `<html>` has the `dark` class **already at `domcontentloaded`** (read it in a `page.on("domcontentloaded")` / `waitForLoadState("domcontentloaded")` evaluate, before hydration finishes): no flash.
  2. Same with `colorScheme: "light"`: no `dark` class.
  3. Choose «Sombre» through the switch on `/systeme` (until `02-auth`; later the user menu): `dark` class on `<html>`, `localStorage.theme === "dark"`; reload with `colorScheme: "light"`: still dark. Choose «Système»: follows the emulated scheme again.
  4. During every load above: **no `console.error` and no hydration warning** (collect `page.on("console")` messages of type `error` and `warning` containing `hydrat`).
  5. A toast fired on `/systeme` in dark mode has the dark Sonner theme (`[data-sonner-theme="dark"]` or the attribute the installed Sonner uses; check it).
- The existing smoke tests stay green.

## 5. Docs

`docs/06-ui.md` already says how the theme works (§10, added with this prompt). If anything you built differs from it, update §10 in the same hand-off and say so.

## 6. Acceptance

**Agent checks**

1. `pnpm typecheck`, `pnpm lint`, `pnpm test`, `pnpm build`, `pnpm test:e2e` clean.
2. `grep -rn "suppressHydrationWarning" src` → only `src/app/layout.tsx` on `<html>`.
3. Screenshots of `/recherches` and `/systeme` in light and dark (desktop) attached to the reply.
4. Mutation invalidations: none.

**Only the human can check** (state these, never claim them)

1. With the OS in dark mode, a hard reload of `/recherches` never shows a white frame first.
2. Switching Clair / Sombre / Système in the menu changes the whole app at once, including the sidebar, popovers, dialogs, the mobile drawer and toasts, with no transition flicker.
3. Dark mode reads well on every `01` component (contrast of muted text, borders, score badges, the citron found marker on dark surfaces).
4. The choice survives a browser restart.

## 7. Hand-off to Abdelhadi (he does all version control)

Never run a git or gh write command (the hook blocks them; AGENTS.md §4 rule 10). When the done checklist passes, **stop and tell Abdelhadi the branch is ready to commit**, with:

1. `git status --short` and `git diff --stat` output.
2. The changed files grouped into the commits below, each with its suggested message.
3. The done checklist as Markdown, ready to paste into his PR description.

Abdelhadi stages, commits, pushes, opens the PR and merges himself.

Suggested commit messages: `fix(ui): theme provider in the root layout` → `feat(dashboard): light, dark and system theme menu` → `test(e2e): theme without flash or hydration warnings`.
