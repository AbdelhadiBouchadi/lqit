# Lqit

Find Moroccan companies that match your ideal customer, with the evidence behind each lead.

I'm Abdelhadi, a fullstack developer in Morocco. I built Lqit (لقيت, "I found it") to work through a real AI product end to end: reading a company's website, turning it into a profile and customer segments, then running background searches that come back with scored leads. It's a portfolio project, so it runs on free plans only and has no paid tier.

## What it does

Working now:

- E-mail sign-up and sign-in
- French app shell with a collapsible sidebar and light, dark or system theme

In progress:

- Business profile generated from your website
- Ideal customer profiles you can edit
- Background lead searches on OpenStreetMap data, with live progress
- A leads table with scores, evidence, a status pipeline and CSV export

## Stack

- **App:** Next.js 16 (App Router), TypeScript strict, tRPC v11, TanStack Query
- **Data:** Drizzle ORM, Neon Postgres, committed migrations
- **Auth:** Better Auth
- **Jobs:** Trigger.dev, with realtime progress in the UI
- **AI:** Vercel AI SDK on free model tiers (Gemini, with Groq as fallback)
- **UI:** shadcn/ui on Base UI, Tailwind v4, next-intl (French)

Each feature lives in its own module under `src/modules/`, with its router, UI and schemas together. Every query is scoped to the signed-in user inside the procedure.

## Run it locally

You need Node 22+, pnpm, a free Neon database and a free Trigger.dev project.

```bash
pnpm install
cp .env.example .env.local   # fill in the values
pnpm db:migrate
pnpm dev
pnpm trigger:dev             # second terminal, for background jobs
```

Checks: `pnpm typecheck`, `pnpm lint`, `pnpm test`, `pnpm test:e2e`.

## How I built it

I plan each feature first: data model, screens and edge cases. Then I use Claude Code to speed up the implementation, and review every change before it lands. Each feature is one branch, and CI runs types, lint, unit and e2e tests before merge.

## Credits

Map and business data © OpenStreetMap contributors, ODbL.
