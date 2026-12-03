# 10 — Agent tooling: skills, MCP servers, hooks

What the coding agent has in this repository, and why. Install steps are in `prompt_material/00-foundation.md` §7.

## 1. Skills

| Skill | Where it comes from | Use it for |
| --- | --- | --- |
| `new-module` | `.claude/skills/new-module/` (this repo) | Scaffolding a vertical slice in `src/modules/<domain>/` |
| `new-trpc-procedure` | `.claude/skills/new-trpc-procedure/` (this repo) | Adding a procedure: auth tier, user-scoped query, input schema, invalidation list |
| `frontend-design` | Anthropic's official Claude Code plugin | Every UI branch |
| `impeccable` | Third-party skill, installed **after reviewing** what its installer adds (it registers hooks and downloads a native binary) | UI polish and design-quality checks on every UI branch. Follow its guidance |
| `french-copy-quality` | Abdelhadi's skill | Every branch with UI copy |
| Trigger.dev skills | Shipped inside `@trigger.dev/sdk` (`node_modules/@trigger.dev/sdk/skills/`) | Read directly; no install |

Not used in this repo: `design-taste-frontend` (it conflicts with `impeccable`; reserved for the separate landing-site project).

## 2. MCP servers (`.mcp.json`, project scope)

| Server | Why |
| --- | --- |
| `shadcn` | Browse and add registry components with the right flags |
| `context7` | Version-matched docs for every library (needs `CONTEXT7_API_KEY`) |
| `neon` | Create branches for risky migrations, inspect schema, run read-only SQL on the dev branch. **Never run DDL through it**: schema changes go through committed migrations |
| `trigger` | Inspect runs, logs and tasks while building `05-lead-searches` |
| `next-devtools` | Runtime errors, routes and build diagnostics from the running dev server |
| `playwright` | Drive the app in a browser to verify a screen before writing the spec |
| `vercel` | Deployment and build logs |
| `github` | **Read-only**: PR and CI status, review comments. The hook blocks every write tool (create PR, push files, merge, branch…) |

Secrets come from environment variables referenced in `.mcp.json` (`${VAR}`), never committed values. Every server here is free with no card (`docs/11-zero-cost.md`); the Vercel MCP works with a Hobby account, the GitHub MCP with a free personal access token.

## 3. Hooks (`.claude/settings.json` → `.claude/hooks/guard.mjs`)

A `PreToolUse` hook blocks, with a message saying what to do instead:

| Blocked | Why | Do instead |
| --- | --- | --- |
| `drizzle-kit push` / `drop`, any `db:push` script | Drops hand-written SQL, skips review | `pnpm db:generate` → read → `pnpm db:migrate` |
| Editing or deleting a **committed** file in `drizzle/` | History must match every database it ran on | A new migration |
| Creating `middleware.ts` | Next.js 16 uses `proxy.ts` | `src/proxy.ts` |
| `npm install`, `npm i`, `yarn add`, `bun add` | One package manager, one lockfile | `pnpm add` |
| Importing `@trpc/react-query` | Legacy integration | `@trpc/tanstack-react-query` |
| Installing or importing `@radix-ui/*` or `vaul` | The UI kit is shadcn on Base UI (`base-nova`) | `components/ui/*` or `@base-ui/react`, `render` prop |
| `export interface` / object `type` aliases in `src/modules/*/types.ts` | Types are inferred | `inferRouterOutputs<AppRouter>` |
| `cacheComponents: true` in `next.config.ts` | Breaks the session-first page pattern | A deliberate migration branch |
| Reading or writing `.env*` files other than `.env.example` | Secrets | Ask the human to set the variable |
| Any git write (`add`, `commit`, `push`, `pull`, `switch`, `checkout`, `merge`, `rebase`, `reset`, `restore`, `stash`, branch/tag creation…), any `gh` write (`pr create/merge`, `repo create`, `api` POST…), GitHub MCP write tools, installing git hooks | Version control is Abdelhadi's (3 Dec 2026): he creates branches, commits, pushes, opens and merges PRs | Stop and hand off: `git status`, suggested commits and messages, done checklist for his PR. Read-only git/gh is allowed |

`permissions.deny` in the same settings file repeats the most important ones, so they hold even if the hook script fails to run.

If a hook blocks something you believe is right, stop and explain; never work around it (renaming the command, writing a script that runs it).
