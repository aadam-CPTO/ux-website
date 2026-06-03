# UX-Brief — Operations Runbook

## What this app is

UX-Brief is a Next.js 15.5 web app that turns a structured stakeholder questionnaire into AI-generated homepage design concepts and then surfaces where stakeholders agree and disagree. An admin creates a session and gets per-stakeholder magic links; each stakeholder fills in a layered brief and immediately receives a Claude-generated concept (hero, scroll structure, visual system, conversion logic, open tensions). Once at least two concepts exist, a "diff" run asks Claude to compare them and produce aligned points, tensions, and priorities. A polling dashboard shows the concepts and the diff in real time, and a companion Figma plugin (Sub-project B) pulls a machine-readable feed to lay the concepts out on a canvas.

## Stack

- **Framework:** Next.js 15.5 (App Router, TypeScript, plain CSS Modules).
- **Database:** Supabase (Postgres). Supabase project name: **"Website Design"**. The schema is already applied to that project; `supabase/schema.sql` is committed for fresh setups.
- **AI:** Anthropic SDK (`@anthropic-ai/sdk`), model `claude-sonnet-4-6`. Claude is called **server-side only** (concept generation and diff). The API key never reaches the browser.
- **Dashboard data path:** no Supabase browser realtime. The dashboard reads via a **service-role snapshot route** (`GET /api/sessions/[id]/snapshot`) and **polls every 4 seconds**. RLS is strict — the anon role cannot read the tables; all reads go through service-role server routes. **Realtime replication toggles are NOT required.**
- **Figma export:** a **separate companion plugin** (Sub-project B), fed by `GET /api/figma-feed?sessionId=<id>&token=<token>`. There is no server-side Figma REST export and no `FIGMA_*` env vars.

## Environment variables

Set these in `.env.local` for local dev and in the hosting provider for production. Template: `.env.local.example`.

| Variable | Exposure | Purpose |
|---|---|---|
| `ANTHROPIC_API_KEY` | **Server-only secret** | Calls Claude for concept + diff generation. |
| `SUPABASE_SERVICE_ROLE_KEY` | **Server-only secret** | Service-role DB access for all server routes (bypasses RLS). |
| `NEXT_PUBLIC_SUPABASE_URL` | Client-public | Supabase project URL. |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Client-public | Anon key (RLS blocks table reads anyway). |
| `NEXT_PUBLIC_APP_URL` | Client-public | Base URL used to build stakeholder magic links. |

The two `NEXT_PUBLIC_*` Supabase vars plus `NEXT_PUBLIC_APP_URL` are baked into the client bundle and are safe to expose. `ANTHROPIC_API_KEY` and `SUPABASE_SERVICE_ROLE_KEY` are secrets — never prefix them with `NEXT_PUBLIC_` and never reference them in client components.

## First-time setup

1. `npm install`
2. Copy the env template and fill it in: `cp .env.local.example .env.local`, then set all five values.
3. **Fresh Supabase project only:** open the Supabase SQL editor and run the contents of `supabase/schema.sql`. This creates the tables (`sessions`, `invite_tokens`, `respondents`, `concepts`, `diffs`) and the RLS policies. **Realtime replication does NOT need to be enabled** — the dashboard polls a service-role route, it does not subscribe to realtime. The "Website Design" project already has the schema applied; you only run this for a brand-new project.

## Running locally

```bash
npm run dev        # start dev server on http://localhost:3000
```

Quality gates:

```bash
npm run test       # vitest unit tests
npm run typecheck  # tsc --noEmit
npm run lint       # eslint
npm run build      # production build
```

### Scripted end-to-end test

`scripts/e2e.sh` drives the full live pipeline (create session → both stakeholders' brief flow → diff → snapshot → figma-feed → sessions list) against a running dev server, using `node` for JSON parsing. With `npm run dev` running in another terminal:

```bash
bash scripts/e2e.sh
```

It exits non-zero if any assertion fails. It creates real rows (Claude + Supabase calls), so run it against a disposable/dev project.

## Using the app (end-to-end)

1. Go to **`/admin`**, create a session: give it a project name and add a stakeholder email per respondent. You get a magic link per email.
2. **Share the magic links** with each stakeholder (`/brief/<sessionId>?token=<token>`).
3. Each stakeholder opens their link, completes the **layered questionnaire**, and on submit immediately gets a **Claude-generated concept**.
4. Once **two or more concepts** exist (the session flips to `ready_to_diff`), click **"Run diff"**. Claude compares the concepts and produces aligned points, tensions, and priorities; the session becomes `diffed`.
5. Watch **`/dashboard/<sessionId>`** — it polls `GET /api/sessions/<id>/snapshot` **every 4 seconds** and renders the concept cards plus the diff.
6. **Feed the Figma plugin (Sub-project B)** the `sessionId` and a valid session `token`; it calls `GET /api/figma-feed?sessionId=<id>&token=<token>` to get per-respondent layout specs (sorted sections) plus the synthesis.

Session status lifecycle: `collecting` → `ready_to_diff` (≥ min concepts) → `diffed` → (optionally) `exported_to_figma`.

## Deploying to Vercel

1. Push the repo to a Git remote (GitHub/GitLab/Bitbucket).
2. Import the project in Vercel.
3. Set the **same five env vars** in the Vercel project settings (Production + Preview as needed). Keep `ANTHROPIC_API_KEY` and `SUPABASE_SERVICE_ROLE_KEY` as secrets.
4. Set **`NEXT_PUBLIC_APP_URL` to the deployed URL** (e.g. `https://your-app.vercel.app`) so generated magic links point to production, not localhost.
5. Deploy. Vercel runs `npm run build` automatically.

## Known v1 limitations

- **`/admin` is unauthenticated.** Anyone who can reach it can create sessions and mint magic links. TODO: gate it (auth / allowlist) before any real external exposure.
- **Invite tokens are not marked used.** Submitting a respondent intentionally leaves `invite_tokens.used` unset so a stakeholder can re-submit after an error — but this means a stakeholder re-submitting **overwrites their existing concept** (concepts upsert on `respondent_id`). To block resubmission, set `invite_tokens.used = true` in the respondents route.
- **Dashboard uses 4-second polling, not push realtime.** Updates appear within ~4s, not instantly. This is a deliberate choice to keep RLS strict and avoid browser realtime.
- **The figma-feed is readable by anyone holding a valid session token.** The token is the only gate on `GET /api/figma-feed`; treat session tokens as shared secrets.
- **RLS keeps the anon client out of the tables.** All reads/writes go through **service-role server routes** — there is no direct browser → Postgres data access. Do not move table reads into client components expecting the anon key to work.
