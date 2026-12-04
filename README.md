# Lqit

Find Moroccan companies that match your ideal customer, with the evidence behind each lead.

> TODO(Abdelhadi): intro paragraph, in your own words. Who you are, why you built this, what you learned.

![Lqit](.github/screenshot.png)
<!-- TODO(Abdelhadi): add the screenshot once a screen is worth showing -->

## What it does

- sign up and sign in with e-mail and password
- a French app shell with a collapsible sidebar and light, dark or system theme

## Stack

Next.js 16, TypeScript, tRPC, TanStack Query, Drizzle with Neon Postgres, Better Auth, Trigger.dev, shadcn/ui and Tailwind v4. UI in French. Runs entirely on free plans.

## Run it locally

```bash
pnpm install
cp .env.example .env.local   # fill in the values
pnpm db:migrate
pnpm dev
pnpm trigger:dev             # second terminal, for background jobs
```

> TODO(Abdelhadi, optional): "How I built it", a few lines on how you work with AI coding tools.

## Credits

Map and business data © OpenStreetMap contributors, ODbL.
