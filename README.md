# Lqit app kit

The files the coding agent needs **before** the first line of the app exists. Copy this folder's contents into the empty repository root, as described in `prompt_material/00-foundation.md` §0.

| Path | What it is |
| --- | --- |
| `AGENTS.md` | The rules, ~150 lines. Every agent reads it first. Ends with an empty Next.js managed block that `next dev` fills in |
| `CLAUDE.md` | Imports `AGENTS.md`, nothing else |
| `docs/00-checklist.md` … `docs/11-zero-cost.md` | One topic per file; `AGENTS.md` §7 says when to read each |
| `.claude/settings.json` | The guard hook + `permissions.deny` backstop + the MCP servers to enable |
| `.claude/hooks/guard.mjs` | Blocks `drizzle-kit push`, edits to committed migrations, `middleware.ts`, npm/yarn, legacy tRPC, hand-written types, `cacheComponents`, `.env` access, every git/gh write (commit, push, switch, merge, branch, PR…: version control is Abdelhadi's). Node, so it works on macOS, Linux and Windows |
| `.claude/skills/new-module/` | Project skill: scaffold a vertical slice |
| `.claude/skills/new-trpc-procedure/` | Project skill: a user-scoped procedure + its invalidation list |
| `.mcp.json` | shadcn, Context7, Neon, Trigger.dev, Next DevTools, Playwright, Vercel, GitHub. Secrets come from env vars |
| `prompt_material/00-foundation.md` … `07-demo-and-limits.md` | One prompt file per v1 branch, in build order |
| `prompt_material/<branch>/` | The approved screens for that branch: PNGs + `screens.md` (layout, states, interactions, copy) |
| `design/lqit-screens-v1.html`, `design/lqit-brand-board-v2.html` | The approved designs (3 Dec 2026 and 2 Dec 2026). Open in a browser: exact copy, spacing, every state |

The brand kit (`../brand/`) is copied next to it as `brand/` in the repository; `00-foundation` and `01-design-system` take files from it.

Versions were checked against the npm registry on 2 December 2026 (`docs/09-versions.md`).
