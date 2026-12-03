#!/usr/bin/env node
// PreToolUse guard for Lqit. Blocks hard-rule violations (AGENTS.md §4, docs/10-agent-tooling.md §3),
// including every git/gh write: version control is done by Abdelhadi himself (AGENTS.md §4 rule 10).
// Exit 2 + a message on stderr = the tool call is blocked and Claude reads the message.
// Exit 0 = allowed. Any internal error allows the call (permissions.deny is the backstop).

import { execFileSync } from 'node:child_process';
import path from 'node:path';

const projectDir = process.env.CLAUDE_PROJECT_DIR ?? process.cwd();

function block(reason, fix) {
  process.stderr.write(
    `Blocked by .claude/hooks/guard.mjs: ${reason}\nDo instead: ${fix}\nIf you think this rule is wrong here, stop and ask the human. Never work around it.\n`,
  );
  process.exit(2);
}

function git(args) {
  try {
    return execFileSync('git', args, {
      cwd: projectDir,
      stdio: ['ignore', 'pipe', 'ignore'],
    })
      .toString()
      .trim();
  } catch {
    return null;
  }
}

function rel(filePath) {
  const abs = path.isAbsolute(filePath)
    ? filePath
    : path.join(projectDir, filePath);
  return path.relative(projectDir, abs).split(path.sep).join('/');
}

const isEnvFile = (p) =>
  /(^|\/)\.env(\.[\w.-]+)?$/.test(p) && !p.endsWith('.env.example');

// ── Version control belongs to Abdelhadi (standing rule, 3 December 2026) ──
// He creates the repo and branches, stages, commits, switches, merges, pushes
// and opens PRs himself. The agent may only READ git state. Allow-list, so a
// git or gh subcommand not listed here is blocked by default.
const VC_FIX =
  'leave version control to Abdelhadi: stop, summarise what changed (`git status`, `git diff --stat`), and suggest a conventional commit message for him to use.';

const GIT_READ_ONLY = new Set([
  'status',
  'diff',
  'log',
  'show',
  'blame',
  'rev-parse',
  'rev-list',
  'ls-files',
  'ls-tree',
  'cat-file',
  'describe',
  'shortlog',
  'grep',
  'reflog',
  'whatchanged',
  'help',
  'version',
  'check-ignore',
  'merge-base',
  'name-rev',
  'for-each-ref',
  'show-ref',
  'count-objects',
  'var',
]);

/** Split a shell command into simple-command segments (rough, good enough for a guard). */
function segments(command) {
  return command
    .split(/\|\||&&|[;|&\n]|\$\(|`/)
    .map((s) => s.trim())
    .filter(Boolean);
}

/** Words of a segment after leading env assignments and wrappers like `sudo`, `npx`, `pnpm exec`. */
function words(segment) {
  const w = segment.split(/\s+/).filter(Boolean);
  while (
    w.length &&
    (/^\w+=/.test(w[0]) ||
      ['sudo', 'env', 'command', 'exec', 'time', 'nohup'].includes(w[0]))
  )
    w.shift();
  if (w[0] === 'pnpm' && (w[1] === 'exec' || w[1] === 'dlx')) w.splice(0, 2);
  else if (w[0] === 'npx' || w[0] === 'bunx') w.shift();
  return w;
}

function gitSubcommand(w) {
  // skip global options: -C <dir>, -c <k=v>, --git-dir=…, --no-pager, -P …
  let i = 1;
  while (i < w.length && w[i].startsWith('-')) {
    if (
      w[i] === '-C' ||
      w[i] === '-c' ||
      w[i] === '--git-dir' ||
      w[i] === '--work-tree' ||
      w[i] === '--namespace'
    )
      i += 2;
    else i += 1;
  }
  return { sub: w[i], args: w.slice(i + 1) };
}

function gitAllowed(sub, args) {
  if (!sub) return true; // bare `git`
  if (GIT_READ_ONLY.has(sub)) return true;
  const flags = args.filter((a) => a.startsWith('-'));
  const positional = args.filter((a) => !a.startsWith('-'));
  switch (sub) {
    case 'branch': // listing only: no name to create, no -d/-D/-m/-M/-c/-C/-f/--set-upstream…
      return (
        positional.length === 0 &&
        flags.every((f) =>
          /^(-a|-r|-v|-vv|--all|--remotes|--list|-l|--show-current|--verbose|--no-color|--color.*|--sort=.*|--contains|--merged|--no-merged|--format=.*)$/.test(
            f,
          ),
        )
      );
    case 'remote':
      return (
        args.length === 0 ||
        (args.length === 1 && args[0] === '-v') ||
        args[0] === 'show' ||
        args[0] === 'get-url'
      );
    case 'tag':
      return (
        positional.length === 0 &&
        flags.every((f) =>
          /^(-l|--list|-n\d*|--sort=.*|--contains|--points-at)$/.test(f),
        )
      );
    case 'stash':
      return args[0] === 'list' || args[0] === 'show';
    case 'config':
      return flags.some((f) =>
        /^(--get|--get-all|--get-regexp|--list|-l|--show-origin)$/.test(f),
      );
    case 'fetch': // updates remote-tracking refs only; never the working tree or local branches
      return (
        !flags.some((f) => /^(--prune-tags|--update-head-ok|-u)$/.test(f)) &&
        !positional.some((p) => p.includes(':'))
      );
    case 'worktree':
      return args[0] === 'list';
    case 'notes':
      return args[0] === 'list' || args[0] === 'show';
    default:
      return false; // add, commit, push, pull, switch, checkout, merge, rebase, reset, restore, revert, cherry-pick, rm, mv, clean, init, clone, am, apply…
  }
}

const GH_READ_ONLY = {
  pr: ['view', 'list', 'checks', 'diff', 'status'],
  run: ['view', 'list', 'watch'],
  workflow: ['view', 'list'],
  issue: ['view', 'list', 'status'],
  repo: ['view'],
  release: ['view', 'list'],
  auth: ['status'],
  search: ['code', 'repos', 'issues', 'prs', 'commits'],
};

function ghAllowed(w) {
  const [, group, action] = w;
  if (
    !group ||
    group === 'help' ||
    group === '--version' ||
    group === 'version'
  )
    return true;
  if (group === 'api') {
    const rest = w.slice(2);
    const method =
      rest.find((a, i) => rest[i - 1] === '-X' || rest[i - 1] === '--method') ??
      (rest.find((a) => /^--method=/.test(a)) || '').split('=')[1];
    const sendsBody = rest.some((a) =>
      /^(-f|-F|--field|--raw-field|--input)(=|$)/.test(a),
    );
    if (method) return method.toUpperCase() === 'GET';
    return !sendsBody; // gh api switches to POST when fields are given
  }
  return (GH_READ_ONLY[group] ?? []).includes(action);
}

function checkVersionControl(command) {
  for (const seg of segments(command)) {
    const w = words(seg);
    if (w[0] === 'git') {
      const { sub, args } = gitSubcommand(w);
      if (!gitAllowed(sub, args)) {
        block(
          `\`git ${sub}${args.length ? ' ' + args.join(' ') : ''}\` changes the repository, and version control is Abdelhadi's: he creates branches, stages, commits, switches, merges and pushes himself. Read-only git (status, diff, log, show, branch listing) is fine.`,
          VC_FIX,
        );
      }
    } else if (w[0] === 'gh') {
      if (!ghAllowed(w)) {
        block(
          `\`${w.slice(0, 3).join(' ')}\` writes to GitHub, and PRs, merges and repo settings are Abdelhadi's. Read-only gh (pr view/list/checks, run view, api GET) is fine.`,
          VC_FIX,
        );
      }
    } else if (
      /^(husky|lefthook)$/.test(w[0] ?? '') ||
      (w[0] === 'pre-commit' && w[1] === 'install')
    ) {
      block(
        "installing git hooks changes Abdelhadi's version-control setup.",
        'propose it in your reply; he decides.',
      );
    }
  }
}

/** GitHub MCP: only read tools (get_*, list_*, search_*). */
function checkMcpTool(tool) {
  const m = /^mcp__github__(.+)$/.exec(tool);
  if (!m) return;
  if (!/^(get|list|search)_/.test(m[1])) {
    block(
      `the GitHub MCP tool \`${m[1]}\` writes to GitHub, and version control is Abdelhadi's.`,
      VC_FIX,
    );
  }
}

function checkBash(command) {
  const cmd = command.replace(/\s+/g, ' ');

  // Checks run per simple command on the program actually invoked, so searching
  // for a forbidden word (`grep -rn "db:push" .`) is allowed; running it is not.
  for (const seg of segments(command)) {
    const w = words(seg);
    const prog = w[0] ?? '';
    const runner =
      prog === 'pnpm' || prog === 'npm' || prog === 'yarn' || prog === 'bun';
    const script = runner ? (w[1] === 'run' ? w[2] : w[1]) : undefined;
    const dk = w.indexOf('drizzle-kit');
    const runsDrizzleKit = dk === 0 || (dk === 1 && runner);

    if (
      (runsDrizzleKit && /^(push|drop)$/.test(w[dk + 1] ?? '')) ||
      (script !== undefined && /^db:(push|drop)$/.test(script))
    ) {
      block(
        '`drizzle-kit push`/`drop` is forbidden at every stage (docs/01-database.md §2).',
        'edit src/database/schema.ts → `pnpm db:generate` → read the SQL → `pnpm db:migrate` → list schema + migration for Abdelhadi to commit together.',
      );
    }
    const removes = prog === 'rm' || prog === 'mv' || prog === 'unlink';
    if (
      removes &&
      w.slice(1).some((a) => /(^|\/)drizzle\//.test(a) || a === 'drizzle')
    ) {
      block(
        'migration files in drizzle/ are never deleted or moved.',
        'fix forward with a new migration (`pnpm db:generate`).',
      );
    }
    if (
      (prog === 'npm' &&
        /^(install|i|add|ci|uninstall|remove|rm|un)$/.test(w[1] ?? '')) ||
      prog === 'yarn' ||
      (prog === 'bun' && /^(add|install|i|remove|rm)$/.test(w[1] ?? ''))
    ) {
      block(
        'this repo uses pnpm only (one lockfile).',
        '`pnpm add <pkg>` / `pnpm install` / `pnpm remove <pkg>`.',
      );
    }
    const installs = prog === 'pnpm' && /^(add|install|i)$/.test(w[1] ?? '');
    if (installs && w.slice(2).some((a) => /^@radix-ui\/|^vaul(@|$)/.test(a))) {
      block(
        'this project uses shadcn on Base UI (base-nova); Radix and vaul are not used.',
        '`pnpm dlx shadcn@latest add <component>` with the Base UI style, or `@base-ui/react` directly (docs/06-ui.md §4).',
      );
    }
    if (
      installs &&
      w.slice(2).some((a) => /^@trpc\/react-query(@|$)/.test(a))
    ) {
      block(
        '`@trpc/react-query` is the legacy integration.',
        'use `@trpc/tanstack-react-query` (docs/03-trpc.md).',
      );
    }
  }
  checkVersionControl(command);
  if (/(^|[\s'"=/])\.env(\.(?!example\b)[\w.-]+)?(\s|$|['"])/.test(cmd)) {
    block(
      '`.env*` files hold secrets and are off-limits to the agent.',
      'read `.env.example` for variable names; ask the human to set values.',
    );
  }
}

function checkFileWrite(filePath, newText, toolName) {
  const p = rel(filePath);

  if (isEnvFile(p)) {
    block(
      '`.env*` files hold secrets and are off-limits to the agent.',
      'add the variable name to `.env.example` and ask the human to set the value.',
    );
  }
  if (/(^|\/)middleware\.(ts|js|mjs)$/.test(p)) {
    block(
      'Next.js 16 replaced middleware.ts with proxy.ts.',
      'write `src/proxy.ts` with `export function proxy()` (docs/02-auth.md §4).',
    );
  }
  if (
    p.startsWith('drizzle/') &&
    git(['cat-file', '-e', `HEAD:${p}`]) !== null
  ) {
    block(
      `\`${p}\` is a committed migration file; editing it desyncs every database it already ran on.`,
      'create a new migration (`pnpm db:generate`, or `pnpm db:generate --custom --name=<name>` for hand-written SQL).',
    );
  }
  if (!newText) return;

  if (
    /\.(ts|tsx|mts|js|mjs)$/.test(p) &&
    /from\s+["']@trpc\/react-query["']/.test(newText)
  ) {
    block(
      '`@trpc/react-query` is the legacy integration.',
      'import from `@trpc/tanstack-react-query` (useTRPC + queryOptions).',
    );
  }
  if (
    /\.(ts|tsx)$/.test(p) &&
    /from\s+["'](@radix-ui\/[\w-]+|vaul)["']/.test(newText)
  ) {
    block(
      'this project uses shadcn on Base UI (base-nova); Radix and vaul are not used.',
      'import from `@/components/ui/*` (Base UI) or `@base-ui/react`; compose with the `render` prop, not `asChild` (docs/06-ui.md §4).',
    );
  }
  if (
    /^src\/modules\/[^/]+\/types\.ts$/.test(p) &&
    /^\s*(export\s+)?(interface\s+\w+|type\s+\w+(<[^>]*>)?\s*=\s*\{)/m.test(
      newText,
    )
  ) {
    block(
      'domain types are inferred, never hand-written (AGENTS.md §4 rule 4).',
      'derive from `inferRouterOutputs<AppRouter>`; only enums mirroring pgEnums are declared by hand.',
    );
  }
  if (
    /^next\.config\.(ts|mjs|js)$/.test(p) &&
    /cacheComponents\s*:\s*true/.test(newText)
  ) {
    block(
      '`cacheComponents` stays off (docs/03-trpc.md §7).',
      'keep the session-first page pattern; Cache Components needs its own migration branch.',
    );
  }
  void toolName;
}

let raw = '';
process.stdin.setEncoding('utf8');
process.stdin.on('data', (chunk) => (raw += chunk));
process.stdin.on('end', () => {
  let input;
  try {
    input = JSON.parse(raw);
  } catch {
    process.exit(0);
  }
  const tool = input.tool_name;
  const ti = input.tool_input ?? {};

  if (typeof tool === 'string' && tool.startsWith('mcp__')) checkMcpTool(tool);
  else if (tool === 'Bash') checkBash(String(ti.command ?? ''));
  else if (tool === 'Write') checkFileWrite(ti.file_path, ti.content, tool);
  else if (tool === 'Edit') checkFileWrite(ti.file_path, ti.new_string, tool);
  else if (tool === 'MultiEdit')
    checkFileWrite(
      ti.file_path,
      (ti.edits ?? []).map((e) => e.new_string).join('\n'),
      tool,
    );
  else if (tool === 'Read' && ti.file_path && isEnvFile(rel(ti.file_path))) {
    block(
      '`.env*` files hold secrets and are off-limits to the agent.',
      'read `.env.example` for variable names.',
    );
  }
  process.exit(0);
});
