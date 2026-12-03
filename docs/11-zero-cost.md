# 11 — Zero cost: every service is free, no card anywhere

**Hard rule (Abdelhadi, 2 December 2026):** the project costs nothing. No service that needs a credit card, a prepaid balance or a paid plan, AI included. Read this before adding any package, API, provider or hosting feature.

## 1. The services and their free limits

Checked on 2 December 2026. Free tiers change: re-check the official page before relying on a number, and update this table when one moves.

| Service | Used for | Card? | Free limits that matter | When the limit is hit |
| --- | --- | --- | --- | --- |
| **Vercel Hobby** | Hosting the app | No | Non-commercial personal use only. 1M function invocations, 4 h active CPU, 100 GB transfer per month; functions up to 300 s; cron at most daily | The feature pauses (no charge) |
| **Neon Free** | Postgres | No | 100 CU-hours per project per month, 1 GB storage per project, 10 branches, scale-to-zero after 5 min | Compute suspends until next month (no charge). Never enable Neon's AI Gateway: it needs a card |
| **Trigger.dev Free** | Background runs, realtime progress | No | $5 of compute credit per month, 20 concurrent runs, **10 concurrent realtime connections**, 1-day log retention | Tasks stop until next month (no charge) |
| **Google Gemini API (AI Studio key)** | Default AI model | No | Per project, community readings (Google doesn't publish them): Flash-Lite ≈ 15 RPM / **500 requests per day**; Flash ≈ 5 RPM / **20 per day**; Gemma ≈ 30 RPM / 14,400 per day. Free-tier prompts may be used by Google to improve its products | HTTP 429 until the window resets |
| **Groq Free** | Fallback model | No | `openai/gpt-oss-120b` 30 RPM / 1,000 per day today, **10 RPM / 100 per day from 14 December 2026**; 8,000 tokens per minute | HTTP 429 |
| **OpenRouter `:free` models** | Last fallback | No | 20 per minute, **50 per day** across all free models (1,000/day needs a $10 purchase: not allowed) | HTTP 429 |
| **Overpass API (OpenStreetMap)** | Finding businesses | No (no key) | ≤ 10,000 queries and 1 GB per day for everyone using our app combined (aim for 1/100 of that); one request at a time; identify the app in the User-Agent; light, non-commercial use; data under ODbL with attribution | HTTP 429/504: wait ≥ 30 s |
| Company websites | Evidence for each lead | No | Public pages only, `robots.txt` respected, polite rate | — |
| GitHub, GitHub Actions | Code, CI | No | Private repo: 2,000 Actions minutes per month | CI stops until next month |
| Context7 | Docs for the agent | No | Free key | — |
| Better Auth | Auth library | No (open source) | Email + password, no email sending in v1 (no free email provider is assumed) | — |

**Not allowed** (paid or card-gated): Google Places API, Browserbase, Kimi / Moonshot, OpenAI, Anthropic API, Neon AI Gateway, any paid Vercel add-on, a custom domain. The app lives on `*.vercel.app`.

## 2. Design rules that follow

1. **Every quota is a budget the code respects.** Requests per day are scarce (Gemini Flash-Lite ≈ 500/day for the whole app). Design for few calls, not many.
2. **Batch AI work.** One call extracts or scores up to 10 companies at once (an array schema), never one call per lead. Target: **≤ 10 model calls per lead search** of 20 leads.
3. **Throttle in Trigger.dev, not in hope.** AI calls and Overpass calls run on Trigger.dev queues with `concurrencyLimit: 1`; retries use exponential back-off with a 30 s minimum on 429.
4. **Provider fallback chain**, configured in `src/modules/agent/server/models.ts`: Gemini → Groq → OpenRouter `:free`. A 429 or a 5xx moves to the next provider; all exhausted ⇒ the run ends `failed` with a French message saying the daily AI quota is reached and the search can be relaunched tomorrow. Partial leads already saved stay.
5. **Caps on runs.** `leadSearches.create` checks, in SQL: a per-user daily cap (`DAILY_RUN_CAP_PER_USER`, default 3) and a global daily cap (`DAILY_RUN_CAP_GLOBAL`, default 30). The demo account can't start live runs at all; it shows seeded runs.
6. **Cache what's public.** Overpass answers are cached in Postgres for 7 days by query hash; fetched pages are not re-fetched within a run.
7. **Track usage, not money.** Each run stores `aiRequests`, `inputTokens`, `outputTokens`, `overpassRequests` and `pagesFetched`, so quota use per run is known from the first prototype.
8. **Send only public business data to models.** Free-tier prompts may be read by the provider. Never send user account data or anything private.
9. **Keep realtime connections short.** Only the run-progress view subscribes, and it unsubscribes when the run ends (10 concurrent connections on the free plan).
10. **Attribution.** Every screen showing OSM-sourced data shows «Données © les contributeurs d’OpenStreetMap» linking to `https://www.openstreetmap.org/copyright`.

## 3. Before adding anything

Ask: does it need a card, a balance, or a paid plan at any point of normal use? If yes, or if you can't tell, **stop and ask the human.** A paid service may only appear behind an adapter that is off by default (e.g. a future `GooglePlacesSource`), never in the default path.
