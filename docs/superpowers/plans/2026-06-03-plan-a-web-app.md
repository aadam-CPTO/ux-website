# UX Brief Web App (Sub-project A) — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A running Next.js 15 app where multiple stakeholders complete a questionnaire, each gets a Claude-generated concept, the facilitator sees a cross-stakeholder diff in a realtime dashboard, and a read-only feed endpoint exposes the data for the Figma plugin (Sub-project B).

**Architecture:** Next.js 15 App Router (TypeScript, plain CSS modules). All Claude + privileged Supabase access happens in server route handlers (Anthropic key server-side only). Supabase (Postgres + realtime) is the datastore. The questionnaire is defined once in `lib/sections.ts`; shared types live in `types/index.ts`. The Figma export from the original build pack is **replaced** by a read-only `GET /api/figma-feed` endpoint plus a `lib/figma-mapping.ts` shaper.

**Tech Stack:** Next.js 15, TypeScript, `@anthropic-ai/sdk` (model `claude-sonnet-4-6`), `@supabase/supabase-js`, `@supabase/ssr`, Vitest (for pure-logic unit tests), plain CSS Modules.

**Testing approach (read this — it deviates from default TDD):** Per the project `CLAUDE.md` ("build incrementally and verify by running the app + checking each spec's Definition of Done"), this plan uses:
- **Real unit tests (Vitest)** for pure-logic units: `parseConceptResponse`, `parseDiffResponse`, `lib/figma-mapping.ts`, and the sections↔Answers id check.
- **DoD verification gates** (curl / Supabase row checks / browser checks) for route handlers, pages, and realtime, where unit tests would mostly mock the world and prove little. Each such task ends with an explicit, runnable verification and an expected result. Do not mark a task done until its verification passes.

**Prerequisites the human must provide (gate before Task 4):**
- A Supabase project (URL + anon key + service-role key).
- An Anthropic API key.
- These go in `.env.local` (Task 1) and the schema is applied (Task 2).

**Reference files already on disk** (`reference/`): `types.ts`, `sections.ts`, `prompts.ts`, `globals.css`, `schema.sql`. Tasks copy these verbatim where noted.

---

## File Structure

```
ux-brief/                       (repo root = Next.js app root)
  app/
    globals.css                 # copied from reference/globals.css
    layout.tsx                  # imports globals.css (from create-next-app, trimmed)
    page.tsx                    # simple landing/redirect
    brief/[sessionId]/page.tsx       # stakeholder questionnaire (client)
    brief/[sessionId]/brief.module.css
    admin/page.tsx                   # facilitator console (client)
    admin/admin.module.css
    dashboard/[sessionId]/page.tsx   # realtime workshop view (client)
    dashboard/[sessionId]/dashboard.module.css
    api/
      generate/route.ts              # POST concept (Claude)
      diff/route.ts                  # POST diff (Claude)
      sessions/route.ts              # POST create + GET list
      sessions/[id]/validate-token/route.ts  # GET token check
      sessions/[id]/respondents/route.ts     # POST save respondent
      figma-feed/route.ts            # GET read-only LayoutSpec feed (+ OPTIONS for CORS)
  lib/
    sections.ts                 # copied from reference/sections.ts
    prompts.ts                  # copied from reference/prompts.ts
    anthropic.ts                # Anthropic client + MODEL constant
    supabase-browser.ts         # browser client
    supabase-server.ts          # service-role server client
    figma-mapping.ts            # Concept + Diff -> FigmaFeed (the plugin contract)
  types/index.ts                # copied from reference/types.ts + contract types appended
  supabase/schema.sql           # copied from reference/schema.sql
  test/
    parse.test.ts
    figma-mapping.test.ts
    sections-sync.test.ts
  .env.local.example
  RUNBOOK.md                    # written in Task 14
```

---

## Task 1: Scaffold + env + types (build pack spec 01)

**Files:**
- Create: app via `create-next-app` (root), `.env.local.example`, `.env.local`
- Copy: `reference/types.ts` -> `types/index.ts`, `reference/globals.css` -> `app/globals.css`
- Modify: `tsconfig.json`, `package.json` (scripts), `types/index.ts` (append contract types)

- [ ] **Step 1: Scaffold Next.js 15 into the repo root**

The repo already exists with `docs/` and `reference/`. Scaffold into it:
```bash
cd ~/Sites/ux-brief
npx create-next-app@latest . --typescript --app --no-tailwind --eslint --no-src-dir --import-alias "@/*" --use-npm
```
If prompted about a non-empty directory, choose to continue (it must keep `docs/`, `reference/`, `.git`).

- [ ] **Step 2: Install dependencies**

```bash
npm i @anthropic-ai/sdk @supabase/supabase-js @supabase/ssr
npm i -D vitest
```

- [ ] **Step 3: Add scripts to `package.json`**

Add to `"scripts"`:
```json
"typecheck": "tsc --noEmit",
"test": "vitest run"
```

- [ ] **Step 4: Confirm the `@/*` path alias in `tsconfig.json`**

Ensure `compilerOptions.paths` contains:
```json
"paths": { "@/*": ["./*"] }
```

- [ ] **Step 5: Create `.env.local.example`** (Figma REST keys from the pack are intentionally dropped)

```
ANTHROPIC_API_KEY=
NEXT_PUBLIC_SUPABASE_URL=
NEXT_PUBLIC_SUPABASE_ANON_KEY=
SUPABASE_SERVICE_ROLE_KEY=
NEXT_PUBLIC_APP_URL=http://localhost:3000
```

- [ ] **Step 6: Copy `.env.local.example` to `.env.local`**

```bash
cp .env.local.example .env.local
```
Then the human fills in real values for `ANTHROPIC_API_KEY`, `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`.

- [ ] **Step 7: Confirm `.gitignore` includes env files**

Verify `.gitignore` contains `.env*` (create-next-app adds this). If not, add:
```
.env*.local
.env.local
```

- [ ] **Step 8: Copy the reference type + style files into place**

```bash
cp reference/types.ts types/index.ts
cp reference/globals.css app/globals.css
```
Ensure `app/layout.tsx` imports `./globals.css` (replace the default font/CSS imports create-next-app added with a single `import './globals.css'`). Remove the default `app/page.module.css` usage; replace `app/page.tsx` body with a minimal landing:
```tsx
export default function Home() {
  return (
    <main style={{ padding: '4rem', maxWidth: 640, margin: '0 auto' }}>
      <h1 className="serif" style={{ fontSize: 32 }}>UX Brief</h1>
      <p className="muted">Facilitators: go to <a href="/admin">/admin</a>.</p>
    </main>
  )
}
```

- [ ] **Step 9: Append the Figma-plugin contract types to `types/index.ts`**

Append to the end of `types/index.ts`:
```ts
// --- Figma plugin contract (consumed by Sub-project B) ---

export interface LayoutSpec {
  version: 1
  respondentId: string
  stakeholder: { name: string; role: string; layer: string }
  page: {
    hero: { headline: string; sub: string; cta: string; visual: string; layout: string }
    sections: { order: number; section: string; rationale: string }[]
    palette: { name: string; hex: string; role: string }[]
    typography: { primary: string; accent: string }
    conversion: { aboveFoldPriority: string; trustSignals: string; mobileDelta: string }
    openTensions: string[]
  }
}

export interface SynthesisSpec {
  version: 1
  sessionId: string
  projectName: string
  items: DiffItem[]
}

export interface FigmaFeed {
  session: { id: string; projectName: string; status: SessionStatus }
  layouts: LayoutSpec[]
  synthesis: SynthesisSpec | null
}
```

- [ ] **Step 10: Verify (DoD spec 01)**

```bash
npm run typecheck
npm run dev
```
Expected: `typecheck` exits 0; dev server starts with no errors; `http://localhost:3000` loads the landing page. Stop the dev server (Ctrl-C) before continuing.

- [ ] **Step 11: Commit**

```bash
git add -A && git commit -m "spec 01: scaffold, env, types + figma contract types"
```

---

## Task 2: Supabase schema + clients (build pack spec 02)

**Files:**
- Copy: `reference/schema.sql` -> `supabase/schema.sql`
- Create: `lib/supabase-browser.ts`, `lib/supabase-server.ts`

- [ ] **Step 1: Copy the schema**

```bash
mkdir -p supabase && cp reference/schema.sql supabase/schema.sql
```

- [ ] **Step 2: HUMAN STEP — apply the schema**

Tell the user, verbatim:
> Open your Supabase project -> SQL Editor -> New query. Paste the entire contents of `supabase/schema.sql` and run it. Then go to Database -> Replication and enable replication for the `concepts` and `diffs` tables (needed for the realtime dashboard in Task 11). Reply "schema applied" when done.

Wait for confirmation before relying on the tables.

- [ ] **Step 3: Create `lib/supabase-browser.ts`**

```ts
import { createBrowserClient } from '@supabase/ssr'

export function createClient() {
  return createBrowserClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!
  )
}
```

- [ ] **Step 4: Create `lib/supabase-server.ts`**

```ts
import { createClient as createSupabaseClient } from '@supabase/supabase-js'

// Service-role client. SERVER ONLY — bypasses RLS. Never import into a client component.
export function createServerClient() {
  return createSupabaseClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!,
    { auth: { persistSession: false } }
  )
}
```

- [ ] **Step 5: Verify the connection with a temporary route**

Create `app/api/_dbcheck/route.ts`:
```ts
import { NextResponse } from 'next/server'
import { createServerClient } from '@/lib/supabase-server'

export async function GET() {
  try {
    const sb = createServerClient()
    const { data, error } = await sb.from('sessions').select('*')
    if (error) throw error
    return NextResponse.json({ ok: true, rows: data })
  } catch (err) {
    console.error('[/api/_dbcheck]', err)
    return NextResponse.json({ error: 'db error' }, { status: 500 })
  }
}
```
Run `npm run dev`, then:
```bash
curl -s http://localhost:3000/api/_dbcheck
```
Expected: `{"ok":true,"rows":[]}` (empty array proves connection + schema). If it errors, fix env/schema before continuing.

- [ ] **Step 6: Remove the temporary route**

```bash
rm -r app/api/_dbcheck
```

- [ ] **Step 7: Verify + commit (DoD spec 02)**

```bash
npm run typecheck
git add -A && git commit -m "spec 02: supabase schema + browser/server clients"
```
DoD: both client files compile; the dbcheck returned an empty array; user confirmed schema ran.

---

## Task 3: Questionnaire model + sections↔Answers sync test (build pack spec 03)

**Files:**
- Copy: `reference/sections.ts` -> `lib/sections.ts`
- Create: `test/sections-sync.test.ts`

- [ ] **Step 1: Copy sections**

```bash
cp reference/sections.ts lib/sections.ts
```

- [ ] **Step 2: Write the sync test** (`test/sections-sync.test.ts`)

This is the build pack's critical constraint as a permanent test instead of a throwaway script. `chips` fields map to `string[]`, all others to `string`.
```ts
import { describe, it, expect } from 'vitest'
import { SECTIONS } from '@/lib/sections'
import type { Answers } from '@/types'

// A sample Answers object with every key present.
const sample: Answers = {
  primaryAudience: '', painPoints: '', audienceRefs: '',
  launchKpi: '', ninetyDayKpi: '', metricOwner: '',
  techConstraints: '', budgetTimeline: '', regulatory: '', hardNos: '',
  layerPurpose: '', successState: '',
  entryPoints: [], journeyMap: '', dropRisk: '',
  mustHave: [], niceToHave: '', remove: '',
  aboveFold: '', scrollOrder: '', mobileDelta: '',
  refSites: '', openFlags: '',
}

describe('sections <-> Answers sync', () => {
  it('every field id is a key on Answers', () => {
    const keys = new Set(Object.keys(sample))
    for (const section of SECTIONS) {
      for (const f of section.fields) {
        expect(keys.has(f.id), `field "${f.id}" missing from Answers`).toBe(true)
      }
    }
  })

  it('chips fields map to array keys, others to string keys', () => {
    for (const section of SECTIONS) {
      for (const f of section.fields) {
        const v = (sample as Record<string, unknown>)[f.id]
        if (f.type === 'chips') expect(Array.isArray(v), `${f.id} should be string[]`).toBe(true)
        else expect(typeof v === 'string', `${f.id} should be string`).toBe(true)
      }
    }
  })
})
```

- [ ] **Step 3: Run the test, expect PASS**

```bash
npx vitest run test/sections-sync.test.ts
```
Expected: 2 passing tests. If a field id fails, the sections/types have drifted — fix `lib/sections.ts` or `types/index.ts` so they match.

- [ ] **Step 4: Commit**

```bash
git add -A && git commit -m "spec 03: questionnaire sections + sync test"
```

---

## Task 4: Anthropic client + concept generation route (build pack spec 04)

**Files:**
- Copy: `reference/prompts.ts` -> `lib/prompts.ts`
- Create: `lib/anthropic.ts`, `app/api/generate/route.ts`, `test/parse.test.ts`

- [ ] **Step 1: Copy prompts**

```bash
cp reference/prompts.ts lib/prompts.ts
```

- [ ] **Step 2: Write parse unit tests** (`test/parse.test.ts`)

```ts
import { describe, it, expect } from 'vitest'
import { parseConceptResponse, parseDiffResponse } from '@/lib/prompts'

describe('parseConceptResponse', () => {
  it('parses clean JSON and attaches rawText', () => {
    const raw = '{"hero":{"headline":"H"},"openTensions":[]}'
    const c = parseConceptResponse(raw)
    expect(c.hero.headline).toBe('H')
    expect(c.rawText).toBe(raw)
  })
  it('strips ```json fences', () => {
    const raw = '```json\n{"hero":{"headline":"H"}}\n```'
    expect(parseConceptResponse(raw).hero.headline).toBe('H')
  })
  it('throws on invalid JSON (no half object)', () => {
    expect(() => parseConceptResponse('not json')).toThrow()
  })
})

describe('parseDiffResponse', () => {
  it('returns the items array', () => {
    const raw = '{"items":[{"type":"aligned","text":"x"}]}'
    expect(parseDiffResponse(raw)[0].type).toBe('aligned')
  })
  it('throws on invalid JSON', () => {
    expect(() => parseDiffResponse('{')).toThrow()
  })
})
```

- [ ] **Step 3: Run parse tests, expect PASS**

```bash
npx vitest run test/parse.test.ts
```
Expected: 5 passing.

- [ ] **Step 4: Create `lib/anthropic.ts`** (single source of truth for the model id)

```ts
import Anthropic from '@anthropic-ai/sdk'

export const MODEL = 'claude-sonnet-4-6'

export function anthropic() {
  return new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY! })
}

// Extract concatenated text from a messages response.
export function textOf(msg: Anthropic.Message): string {
  return msg.content
    .filter((b): b is Anthropic.TextBlock => b.type === 'text')
    .map(b => b.text)
    .join('')
}
```

- [ ] **Step 5: Create `app/api/generate/route.ts`**

```ts
import { NextResponse } from 'next/server'
import { anthropic, MODEL, textOf } from '@/lib/anthropic'
import { buildConceptPrompt, parseConceptResponse } from '@/lib/prompts'
import { createServerClient } from '@/lib/supabase-server'
import type { GenerateConceptRequest } from '@/types'

export async function POST(req: Request) {
  try {
    const body = (await req.json()) as GenerateConceptRequest
    const { respondentId, sessionId, answers, name, role, layer } = body
    if (!respondentId || !sessionId || !answers || !name || !role || !layer) {
      return NextResponse.json({ error: 'Missing required fields' }, { status: 400 })
    }

    const prompt = buildConceptPrompt(name, role, layer, answers)
    const msg = await anthropic().messages.create({
      model: MODEL,
      max_tokens: 2000,
      messages: [{ role: 'user', content: prompt }],
    })
    const concept = parseConceptResponse(textOf(msg)) // throws on bad JSON -> caught below

    const sb = createServerClient()
    const { error: upsertErr } = await sb
      .from('concepts')
      .upsert(
        { respondent_id: respondentId, session_id: sessionId, concept_json: concept, raw_text: concept.rawText },
        { onConflict: 'respondent_id' }
      )
    if (upsertErr) throw upsertErr

    // If enough concepts exist, advance the session status.
    const { count } = await sb
      .from('concepts')
      .select('id', { count: 'exact', head: true })
      .eq('session_id', sessionId)
    const { data: session } = await sb
      .from('sessions')
      .select('min_respondents_for_diff,status')
      .eq('id', sessionId)
      .single()
    if (session && (count ?? 0) >= session.min_respondents_for_diff && session.status === 'collecting') {
      await sb.from('sessions').update({ status: 'ready_to_diff' }).eq('id', sessionId)
    }

    return NextResponse.json({ concept })
  } catch (err) {
    console.error('[/api/generate]', err)
    return NextResponse.json({ error: 'Failed to generate concept' }, { status: 500 })
  }
}
```

- [ ] **Step 6: Verify (DoD spec 04) — needs a real respondent row**

Insert a respondent manually (Supabase SQL editor), substituting a real session id once you have one (or create a throwaway session row first):
```sql
insert into sessions (project_name, created_by) values ('Test', 'tester') returning id;
-- copy the returned id into the next insert:
insert into respondents (session_id, name, role, layer, answers)
values ('<SESSION_ID>', 'Test User', 'PM', 'Discovery · All contributors', '{}') returning id;
```
Then:
```bash
curl -s -X POST http://localhost:3000/api/generate \
  -H 'content-type: application/json' \
  -d '{"respondentId":"<RESP_ID>","sessionId":"<SESSION_ID>","name":"Test User","role":"PM","layer":"Discovery · All contributors","answers":{"primaryAudience":"families","painPoints":"tap water","audienceRefs":"Dyson","launchKpi":"500 subs","ninetyDayKpi":"3% CVR","metricOwner":"growth","techConstraints":"Webflow","budgetTimeline":"Q3","regulatory":"RTL","hardNos":"no medical claims","layerPurpose":"convert traffic","successState":"add to cart","entryPoints":["Paid social ad"],"journeyMap":"land->scan->click","dropRisk":"hero","mustHave":["Hero","Nav"],"niceToHave":"chat","remove":"banner","aboveFold":"headline+cta","scrollOrder":"1 hero 2 proof","mobileDelta":"sticky cta","refSites":"WHOOP","openFlags":"pricing"}}'
```
Expected: a JSON body `{"concept":{...}}` with `hero`, `scrollStructure`, `visualSystem`, etc. In Supabase, the `concepts` row exists with `concept_json` and `raw_text` populated. Then test a bad body returns a structured error not a crash:
```bash
curl -s -X POST http://localhost:3000/api/generate -H 'content-type: application/json' -d '{}'
```
Expected: `{"error":"Missing required fields"}` with HTTP 400.

- [ ] **Step 7: Commit**

```bash
git add -A && git commit -m "spec 04: anthropic client + concept generation route + parse tests"
```

---

## Task 5: Brief endpoints — validate-token + respondents (build pack spec 05a/5b)

**This is the historically fragile seam. Build and verify these BEFORE the page.**

**Files:**
- Create: `app/api/sessions/[id]/validate-token/route.ts`, `app/api/sessions/[id]/respondents/route.ts`

- [ ] **Step 1: Create `app/api/sessions/[id]/validate-token/route.ts`**

Note Next.js 15: `params` is a Promise and must be awaited.
```ts
import { NextResponse } from 'next/server'
import { createServerClient } from '@/lib/supabase-server'

export async function GET(req: Request, ctx: { params: Promise<{ id: string }> }) {
  try {
    const { id: sessionId } = await ctx.params
    const token = new URL(req.url).searchParams.get('token')
    if (!token) return NextResponse.json({ valid: false, session: null })

    const sb = createServerClient()
    const { data: tok } = await sb
      .from('invite_tokens')
      .select('id, expires_at')
      .eq('session_id', sessionId)
      .eq('token', token)
      .gt('expires_at', new Date().toISOString())
      .maybeSingle()
    if (!tok) return NextResponse.json({ valid: false, session: null })

    const { data: session } = await sb
      .from('sessions')
      .select('id, project_name, created_by, status, min_respondents_for_diff, created_at, updated_at')
      .eq('id', sessionId)
      .single()

    return NextResponse.json({ valid: true, session })
  } catch (err) {
    console.error('[/api/validate-token]', err)
    // Never throw to the client — treat any error as invalid.
    return NextResponse.json({ valid: false, session: null })
  }
}
```

- [ ] **Step 2: Create `app/api/sessions/[id]/respondents/route.ts`**

Re-validate the token server-side (defense in depth). Default: do NOT mark the token used, so a stakeholder can retry after an error.
```ts
import { NextResponse } from 'next/server'
import { createServerClient } from '@/lib/supabase-server'
import type { Answers, Layer } from '@/types'

interface Body { name: string; role: string; layer: Layer; answers: Answers; token: string }

export async function POST(req: Request, ctx: { params: Promise<{ id: string }> }) {
  try {
    const { id: sessionId } = await ctx.params
    const { name, role, layer, answers, token } = (await req.json()) as Body
    if (!name || !role || !layer || !token) {
      return NextResponse.json({ error: 'Missing required fields' }, { status: 400 })
    }

    const sb = createServerClient()
    const { data: tok } = await sb
      .from('invite_tokens')
      .select('id')
      .eq('session_id', sessionId)
      .eq('token', token)
      .gt('expires_at', new Date().toISOString())
      .maybeSingle()
    if (!tok) return NextResponse.json({ error: 'Invalid or expired token' }, { status: 403 })

    const { data: row, error } = await sb
      .from('respondents')
      .insert({ session_id: sessionId, name, role, layer, answers })
      .select('id')
      .single()
    if (error) throw error

    // NOTE: token left unused on purpose (allow re-submission on error). To block
    // resubmission, set invite_tokens.used = true here.
    return NextResponse.json({ respondentId: row.id })
  } catch (err) {
    console.error('[/api/respondents]', err)
    return NextResponse.json({ error: 'Failed to save respondent' }, { status: 500 })
  }
}
```

- [ ] **Step 3: Verify both endpoints (DoD spec 05a/5b)**

Create a real token in Supabase:
```sql
insert into invite_tokens (session_id, email) values ('<SESSION_ID>', 'a@b.com') returning token;
```
Then:
```bash
# good token -> valid:true + session
curl -s "http://localhost:3000/api/sessions/<SESSION_ID>/validate-token?token=<TOKEN>"
# bad token -> valid:false
curl -s "http://localhost:3000/api/sessions/<SESSION_ID>/validate-token?token=NOPE"
# save respondent -> {respondentId}
curl -s -X POST "http://localhost:3000/api/sessions/<SESSION_ID>/respondents" \
  -H 'content-type: application/json' \
  -d '{"name":"A","role":"PM","layer":"Discovery · All contributors","answers":{},"token":"<TOKEN>"}'
# bad token save -> 403
curl -s -X POST "http://localhost:3000/api/sessions/<SESSION_ID>/respondents" \
  -H 'content-type: application/json' \
  -d '{"name":"A","role":"PM","layer":"Discovery · All contributors","answers":{},"token":"NOPE"}'
```
Expected: `{"valid":true,...}`, `{"valid":false,...}`, `{"respondentId":"..."}` (row appears in `respondents`), `{"error":"Invalid or expired token"}` (403).

- [ ] **Step 4: Commit**

```bash
git add -A && git commit -m "spec 05a/5b: validate-token + respondents endpoints (verified)"
```

---

## Task 6: Brief page (build pack spec 05c)

**Files:**
- Create: `app/brief/[sessionId]/page.tsx`, `app/brief/[sessionId]/brief.module.css`

- [ ] **Step 1: Create `app/brief/[sessionId]/brief.module.css`**

```css
.wrap { max-width: 640px; margin: 0 auto; padding: 3rem 1.25rem 6rem; }
.eyebrow { font-family: var(--font-mono); font-size: 11px; letter-spacing: .08em; text-transform: uppercase; color: var(--text-3); }
.h1 { font-family: var(--font-serif); font-size: 30px; margin: .25rem 0 1rem; }
.why { color: var(--text-2); margin-bottom: 1.5rem; }
.field { margin-bottom: 1.1rem; }
.label { display: block; font-size: 13px; margin-bottom: .35rem; }
.chips { display: flex; flex-wrap: wrap; gap: 8px; }
.footer { display: flex; justify-content: space-between; margin-top: 2rem; }
.progressWrap { margin-bottom: 2rem; }
.center { text-align: center; padding: 4rem 0; }
```

- [ ] **Step 2: Create `app/brief/[sessionId]/page.tsx`**

A client component. Multi-step: validate token -> identity -> 8 sections -> submit (save then generate) -> done.
```tsx
'use client'
import { useEffect, useState, use } from 'react'
import { useSearchParams } from 'next/navigation'
import { SECTIONS } from '@/lib/sections'
import type { Answers, Concept, Layer, Session } from '@/types'
import s from './brief.module.css'

const LAYERS: Layer[] = [
  'Layer 1 · Brand + SEO', 'Layer 2 · UX + Performance',
  'Layer 3 · UX + Performance + Tech', 'Discovery · All contributors',
]

const EMPTY: Answers = {
  primaryAudience: '', painPoints: '', audienceRefs: '', launchKpi: '', ninetyDayKpi: '',
  metricOwner: '', techConstraints: '', budgetTimeline: '', regulatory: '', hardNos: '',
  layerPurpose: '', successState: '', entryPoints: [], journeyMap: '', dropRisk: '',
  mustHave: [], niceToHave: '', remove: '', aboveFold: '', scrollOrder: '', mobileDelta: '',
  refSites: '', openFlags: '',
}

type Phase = 'loading' | 'invalid' | 'identity' | 'sections' | 'generating' | 'done'

export default function BriefPage({ params }: { params: Promise<{ sessionId: string }> }) {
  const { sessionId } = use(params)
  const token = useSearchParams().get('token') ?? ''
  const [phase, setPhase] = useState<Phase>('loading')
  const [session, setSession] = useState<Session | null>(null)
  const [name, setName] = useState(''); const [role, setRole] = useState('')
  const [layer, setLayer] = useState<Layer>(LAYERS[3])
  const [answers, setAnswers] = useState<Answers>(EMPTY)
  const [step, setStep] = useState(0)
  const [status, setStatus] = useState('')
  const [concept, setConcept] = useState<Concept | null>(null)

  useEffect(() => {
    if (!token) { setPhase('invalid'); return }
    fetch(`/api/sessions/${sessionId}/validate-token?token=${encodeURIComponent(token)}`)
      .then(r => r.json())
      .then(d => { if (d.valid) { setSession(d.session); setPhase('identity') } else setPhase('invalid') })
      .catch(() => setPhase('invalid'))
  }, [sessionId, token])

  function setField(id: string, value: string | string[]) {
    setAnswers(a => ({ ...a, [id]: value }))
  }
  function toggleChip(id: string, opt: string) {
    setAnswers(a => {
      const cur = (a[id as keyof Answers] as string[]) ?? []
      return { ...a, [id]: cur.includes(opt) ? cur.filter(x => x !== opt) : [...cur, opt] }
    })
  }

  async function submit() {
    setPhase('generating'); setStatus('Saving your answers…')
    try {
      const saveRes = await fetch(`/api/sessions/${sessionId}/respondents`, {
        method: 'POST', headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ name, role, layer, answers, token }),
      })
      const saved = await saveRes.json()
      if (!saveRes.ok) throw new Error(saved.error || 'save failed')
      setStatus('Generating your concept with Claude…')
      const genRes = await fetch('/api/generate', {
        method: 'POST', headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ respondentId: saved.respondentId, sessionId, answers, name, role, layer }),
      })
      const gen = await genRes.json()
      if (!genRes.ok) throw new Error(gen.error || 'generation failed')
      setConcept(gen.concept); setPhase('done')
    } catch (e) {
      setStatus(`Something went wrong: ${(e as Error).message}. You can try submitting again.`)
      setPhase('sections')
    }
  }

  if (phase === 'loading') return <div className={s.wrap}><p className={s.center}>Loading…</p></div>
  if (phase === 'invalid') return <div className={s.wrap}><div className={s.center}><h1 className={s.h1}>Invalid or expired link</h1><p className="muted">Ask your facilitator for a fresh link.</p></div></div>

  if (phase === 'identity') return (
    <div className={s.wrap}>
      <div className={s.eyebrow}>{session?.projectName}</div>
      <h1 className={s.h1}>Let’s start with you</h1>
      <div className={s.field}><label className={s.label}>Your name</label><input value={name} onChange={e => setName(e.target.value)} /></div>
      <div className={s.field}><label className={s.label}>Your role</label><input value={role} onChange={e => setRole(e.target.value)} /></div>
      <div className={s.field}><label className={s.label}>Layer</label>
        <select value={layer} onChange={e => setLayer(e.target.value as Layer)}>{LAYERS.map(l => <option key={l} value={l}>{l}</option>)}</select>
      </div>
      <div className={s.footer}><span /><button className="btn btn-primary" disabled={!name || !role} onClick={() => setPhase('sections')}>Begin</button></div>
    </div>
  )

  if (phase === 'sections') {
    const section = SECTIONS[step]
    const pct = Math.round(((step + 1) / SECTIONS.length) * 100)
    return (
      <div className={s.wrap}>
        <div className={s.progressWrap}><div className="progress-track"><div className="progress-fill" style={{ width: `${pct}%` }} /></div></div>
        <div className={s.eyebrow}>Section {step + 1} / {SECTIONS.length}</div>
        <h1 className={s.h1}>{section.title}</h1>
        <p className={s.why}>{section.why}</p>
        {section.fields.map(f => (
          <div key={f.id} className={s.field}>
            <label className={s.label}>{f.label}</label>
            {f.type === 'text' && <input placeholder={f.placeholder} value={answers[f.id as keyof Answers] as string} onChange={e => setField(f.id, e.target.value)} />}
            {f.type === 'textarea' && <textarea rows={f.rows ?? 3} placeholder={f.placeholder} value={answers[f.id as keyof Answers] as string} onChange={e => setField(f.id, e.target.value)} />}
            {f.type === 'chips' && <div className={s.chips}>{(f.options ?? []).map(opt => {
              const on = ((answers[f.id as keyof Answers] as string[]) ?? []).includes(opt)
              return <span key={opt} className={`chip ${on ? 'selected' : ''}`} onClick={() => toggleChip(f.id, opt)}>{opt}</span>
            })}</div>}
          </div>
        ))}
        {status && <p className="hint">{status}</p>}
        <div className={s.footer}>
          <button className="btn btn-ghost" disabled={step === 0} onClick={() => setStep(step - 1)}>Back</button>
          {step < SECTIONS.length - 1
            ? <button className="btn btn-primary" onClick={() => setStep(step + 1)}>Next</button>
            : <button className="btn btn-accent" onClick={submit}>Submit & generate</button>}
        </div>
      </div>
    )
  }

  if (phase === 'generating') return <div className={s.wrap}><div className={s.center}><h1 className={s.h1}>Working…</h1><p className="muted">{status}</p></div></div>

  return (
    <div className={s.wrap}>
      <div className={s.eyebrow}>Your concept</div>
      <h1 className={s.h1}>{concept?.hero.headline}</h1>
      <p className={s.why}>{concept?.hero.sub}</p>
      <div className="card"><p className="hint">Thanks, {name}. Your concept has been saved and shared with the facilitator.</p></div>
    </div>
  )
}
```

- [ ] **Step 3: Verify (DoD spec 05c)**

With the dev server running, open in a browser:
```
http://localhost:3000/brief/<SESSION_ID>?token=<TOKEN>
```
Expected: identity step shows. Complete identity + all 8 sections + Submit. Confirm: a respondent row + a concept row appear in Supabase; the done screen shows the hero headline. Open with `?token=NOPE` -> "Invalid or expired link". Watch the browser console — no unhandled promise rejections in the happy path.

- [ ] **Step 4: Commit**

```bash
git add -A && git commit -m "spec 05c: brief page (questionnaire UI)"
```

---

## Task 7: Diff generation route (build pack spec 06)

**Files:**
- Create: `app/api/diff/route.ts`

- [ ] **Step 1: Create `app/api/diff/route.ts`**

```ts
import { NextResponse } from 'next/server'
import { anthropic, MODEL, textOf } from '@/lib/anthropic'
import { buildDiffPrompt, parseDiffResponse } from '@/lib/prompts'
import { createServerClient } from '@/lib/supabase-server'
import type { Concept } from '@/types'

export async function POST(req: Request) {
  try {
    const { sessionId } = (await req.json()) as { sessionId: string }
    if (!sessionId) return NextResponse.json({ error: 'Missing sessionId' }, { status: 400 })

    const sb = createServerClient()
    const { data: rows, error } = await sb
      .from('respondents')
      .select('name, role, concepts(concept_json)')
      .eq('session_id', sessionId)
    if (error) throw error

    const shaped = (rows ?? [])
      .map(r => {
        const c = (r as { concepts?: { concept_json: Concept }[] }).concepts?.[0]?.concept_json ?? null
        return { name: r.name as string, role: r.role as string, concept: c }
      })
      .filter(r => r.concept)
    if (shaped.length < 2) return NextResponse.json({ error: 'Need at least 2 concepts to diff' }, { status: 400 })

    const msg = await anthropic().messages.create({
      model: MODEL, max_tokens: 1500,
      messages: [{ role: 'user', content: buildDiffPrompt(shaped) }],
    })
    const raw = textOf(msg)
    const items = parseDiffResponse(raw)

    const { error: upErr } = await sb
      .from('diffs')
      .upsert({ session_id: sessionId, items, raw_text: raw }, { onConflict: 'session_id' })
    if (upErr) throw upErr
    await sb.from('sessions').update({ status: 'diffed' }).eq('id', sessionId)

    return NextResponse.json({ diff: { sessionId, items, rawText: raw, generatedAt: new Date().toISOString() } })
  } catch (err) {
    console.error('[/api/diff]', err)
    return NextResponse.json({ error: 'Failed to generate diff' }, { status: 500 })
  }
}
```

- [ ] **Step 2: Verify (DoD spec 06)**

Ensure the session has ≥2 concepts (run the brief flow twice with different answers, or insert a second respondent + call `/api/generate` again). Then:
```bash
curl -s -X POST http://localhost:3000/api/diff -H 'content-type: application/json' -d '{"sessionId":"<SESSION_ID>"}'
```
Expected: `{"diff":{"items":[...]}}` with a mix of `aligned`/`tension`/`priority`; tension items name respondents. Run it twice — the `diffs` row updates (one row per session, not duplicated). With a session having <2 concepts, expect HTTP 400 `{"error":"Need at least 2 concepts to diff"}`.

- [ ] **Step 3: Commit**

```bash
git add -A && git commit -m "spec 06: diff generation route"
```

---

## Task 8: Sessions API — create + list (build pack spec 07 part 1)

**Files:**
- Create: `app/api/sessions/route.ts`

- [ ] **Step 1: Create `app/api/sessions/route.ts`**

```ts
import { NextResponse } from 'next/server'
import { createServerClient } from '@/lib/supabase-server'

export async function POST(req: Request) {
  try {
    const { projectName, createdBy, emails, minRespondents } =
      (await req.json()) as { projectName: string; createdBy: string; emails: string[]; minRespondents?: number }
    if (!projectName || !createdBy || !Array.isArray(emails) || emails.length === 0) {
      return NextResponse.json({ error: 'Missing required fields' }, { status: 400 })
    }
    const sb = createServerClient()
    const { data: session, error } = await sb
      .from('sessions')
      .insert({ project_name: projectName, created_by: createdBy, min_respondents_for_diff: minRespondents ?? 2 })
      .select('*')
      .single()
    if (error) throw error

    const { data: tokens, error: tErr } = await sb
      .from('invite_tokens')
      .insert(emails.map(email => ({ session_id: session.id, email })))
      .select('email, token')
    if (tErr) throw tErr

    const base = process.env.NEXT_PUBLIC_APP_URL ?? 'http://localhost:3000'
    const links = (tokens ?? []).map(t => ({ email: t.email, url: `${base}/brief/${session.id}?token=${t.token}` }))
    return NextResponse.json({ session, links })
  } catch (err) {
    console.error('[/api/sessions]', err)
    return NextResponse.json({ error: 'Failed to create session' }, { status: 500 })
  }
}

export async function GET() {
  try {
    const sb = createServerClient()
    const { data, error } = await sb
      .from('sessions')
      .select('id, project_name, created_by, status, min_respondents_for_diff, created_at, respondents(count)')
      .order('created_at', { ascending: false })
    if (error) throw error
    const sessions = (data ?? []).map(r => ({
      ...r,
      respondentCount: (r as { respondents?: { count: number }[] }).respondents?.[0]?.count ?? 0,
    }))
    return NextResponse.json({ sessions })
  } catch (err) {
    console.error('[/api/sessions]', err)
    return NextResponse.json({ error: 'Failed to list sessions' }, { status: 500 })
  }
}
```

- [ ] **Step 2: Verify**

```bash
curl -s -X POST http://localhost:3000/api/sessions -H 'content-type: application/json' \
  -d '{"projectName":"Wisewell US Homepage","createdBy":"aadam","emails":["a@b.com","c@d.com"],"minRespondents":2}'
curl -s http://localhost:3000/api/sessions
```
Expected: POST returns `{session, links}` with 2 links shaped `/brief/<id>?token=<token>`. GET returns `{sessions:[...]}` newest-first with `respondentCount`.

- [ ] **Step 3: Commit**

```bash
git add -A && git commit -m "spec 07: sessions create + list API"
```

---

## Task 9: Admin page (build pack spec 07 part 2)

**Files:**
- Create: `app/admin/page.tsx`, `app/admin/admin.module.css`

- [ ] **Step 1: Create `app/admin/admin.module.css`**

```css
.wrap { max-width: 880px; margin: 0 auto; padding: 3rem 1.25rem 6rem; }
.h1 { font-family: var(--font-serif); font-size: 30px; margin-bottom: 1.5rem; }
.row { display: flex; gap: 1rem; flex-wrap: wrap; }
.col { flex: 1; min-width: 240px; }
.field { margin-bottom: 1rem; }
.label { display: block; font-size: 13px; margin-bottom: .35rem; }
.links { margin-top: 1rem; display: grid; gap: .5rem; }
.linkRow { display: flex; gap: .5rem; align-items: center; }
.linkRow input { font-family: var(--font-mono); font-size: 11px; }
.session { display: flex; justify-content: space-between; align-items: center; gap: 1rem; margin-bottom: .6rem; }
.actions { display: flex; gap: .5rem; }
.sep { margin: 2.5rem 0; border: none; border-top: 1px solid var(--border); }
```

- [ ] **Step 2: Create `app/admin/page.tsx`**

```tsx
'use client'
// TODO(prod): gate /admin behind Supabase Auth (email allowlist) or HTTP basic auth middleware.
import { useEffect, useState } from 'react'
import s from './admin.module.css'

interface SessionRow { id: string; project_name: string; status: string; respondentCount: number; created_at: string }

export default function Admin() {
  const [projectName, setProjectName] = useState(''); const [createdBy, setCreatedBy] = useState('')
  const [emails, setEmails] = useState(''); const [links, setLinks] = useState<{ email: string; url: string }[]>([])
  const [sessions, setSessions] = useState<SessionRow[]>([]); const [busy, setBusy] = useState('')

  async function load() {
    const d = await fetch('/api/sessions').then(r => r.json())
    setSessions(d.sessions ?? [])
  }
  useEffect(() => { load() }, [])

  async function create() {
    setBusy('create')
    const emailList = emails.split('\n').map(e => e.trim()).filter(Boolean)
    const d = await fetch('/api/sessions', {
      method: 'POST', headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ projectName, createdBy, emails: emailList, minRespondents: 2 }),
    }).then(r => r.json())
    setLinks(d.links ?? []); setBusy(''); load()
  }
  async function runDiff(id: string) {
    setBusy(id)
    await fetch('/api/diff', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ sessionId: id }) })
    setBusy(''); load()
  }

  return (
    <div className={s.wrap}>
      <h1 className={s.h1}>Facilitator console</h1>
      <div className="card">
        <div className={s.row}>
          <div className={s.col}><div className={s.field}><label className={s.label}>Project name</label><input value={projectName} onChange={e => setProjectName(e.target.value)} /></div></div>
          <div className={s.col}><div className={s.field}><label className={s.label}>Created by</label><input value={createdBy} onChange={e => setCreatedBy(e.target.value)} /></div></div>
        </div>
        <div className={s.field}><label className={s.label}>Stakeholder emails (one per line)</label><textarea rows={3} value={emails} onChange={e => setEmails(e.target.value)} /></div>
        <button className="btn btn-primary" disabled={!projectName || !createdBy || !emails || busy === 'create'} onClick={create}>{busy === 'create' ? 'Creating…' : 'Create session'}</button>
        {links.length > 0 && <div className={s.links}>{links.map(l => (
          <div key={l.email} className={s.linkRow}><span className="hint" style={{ minWidth: 140 }}>{l.email}</span><input readOnly value={l.url} onFocus={e => e.currentTarget.select()} /></div>
        ))}</div>}
      </div>

      <hr className={s.sep} />
      <h2 className="serif" style={{ fontSize: 20, marginBottom: '1rem' }}>Sessions</h2>
      {sessions.map(ss => (
        <div key={ss.id} className="card" style={{ marginBottom: '.6rem' }}>
          <div className={s.session}>
            <div>
              <strong>{ss.project_name}</strong>
              <div className="hint">{ss.respondentCount} respondents · <span className={`badge badge-${ss.status === 'diffed' ? 'aligned' : ss.status === 'ready_to_diff' ? 'priority' : 'tension'}`}>{ss.status}</span> · {new Date(ss.created_at).toLocaleDateString()}</div>
            </div>
            <div className={s.actions}>
              <a className="btn btn-ghost btn-sm" href={`/dashboard/${ss.id}`}>View diff</a>
              {(ss.status === 'ready_to_diff' || ss.status === 'diffed') && <button className="btn btn-accent btn-sm" disabled={busy === ss.id} onClick={() => runDiff(ss.id)}>{busy === ss.id ? 'Running…' : 'Run diff'}</button>}
            </div>
          </div>
        </div>
      ))}
    </div>
  )
}
```

- [ ] **Step 3: Verify (DoD spec 07)**

Open `http://localhost:3000/admin`. Create a session with 2 emails -> 2 copyable links appear; the session shows in the list with a status badge + respondent count. Paste a generated link into the browser -> it opens the brief page with a valid token (closes the loop with Task 6). As stakeholders submit, the count updates on reload.

- [ ] **Step 4: Commit**

```bash
git add -A && git commit -m "spec 07: admin console page"
```

---

## Task 10: Figma mapping helper + tests (replaces build pack spec 09, part 1)

**Files:**
- Create: `lib/figma-mapping.ts`, `test/figma-mapping.test.ts`

- [ ] **Step 1: Create `lib/figma-mapping.ts`**

```ts
import type { Concept, DiffItem, FigmaFeed, LayoutSpec, SessionStatus, SynthesisSpec } from '@/types'

export function conceptToLayoutSpec(
  respondentId: string,
  stakeholder: { name: string; role: string; layer: string },
  concept: Concept
): LayoutSpec {
  return {
    version: 1,
    respondentId,
    stakeholder,
    page: {
      hero: { ...concept.hero },
      sections: [...concept.scrollStructure].sort((a, b) => a.order - b.order),
      palette: concept.visualSystem.palette,
      typography: concept.visualSystem.typography,
      conversion: concept.conversionLogic,
      openTensions: concept.openTensions,
    },
  }
}

export function buildFigmaFeed(input: {
  session: { id: string; projectName: string; status: SessionStatus }
  respondents: { id: string; name: string; role: string; layer: string; concept: Concept | null }[]
  diffItems: DiffItem[] | null
}): FigmaFeed {
  const layouts = input.respondents
    .filter(r => r.concept)
    .map(r => conceptToLayoutSpec(r.id, { name: r.name, role: r.role, layer: r.layer }, r.concept!))

  const synthesis: SynthesisSpec | null =
    input.diffItems && input.diffItems.length > 0
      ? { version: 1, sessionId: input.session.id, projectName: input.session.projectName, items: input.diffItems }
      : null

  return { session: input.session, layouts, synthesis }
}
```

- [ ] **Step 2: Write tests** (`test/figma-mapping.test.ts`)

```ts
import { describe, it, expect } from 'vitest'
import { buildFigmaFeed, conceptToLayoutSpec } from '@/lib/figma-mapping'
import type { Concept } from '@/types'

const concept: Concept = {
  hero: { headline: 'H', sub: 'S', layout: 'L', visual: 'V', cta: 'C' },
  scrollStructure: [{ order: 2, section: 'B', rationale: 'r2' }, { order: 1, section: 'A', rationale: 'r1' }],
  visualSystem: { typography: { primary: 'DM Serif', accent: 'DM Mono' }, palette: [{ name: 'ink', hex: '#111', role: 'text' }], aesthetic: 'clean' },
  conversionLogic: { aboveFoldPriority: 'cta', trustSignals: 'badges', mobileDelta: 'sticky' },
  openTensions: ['pricing?'], rawText: '{}',
}

describe('conceptToLayoutSpec', () => {
  it('sorts sections by order', () => {
    const ls = conceptToLayoutSpec('r1', { name: 'A', role: 'PM', layer: 'X' }, concept)
    expect(ls.page.sections.map(s => s.order)).toEqual([1, 2])
    expect(ls.version).toBe(1)
  })
})

describe('buildFigmaFeed', () => {
  it('includes only respondents with concepts; synthesis null when no diff', () => {
    const feed = buildFigmaFeed({
      session: { id: 's1', projectName: 'P', status: 'collecting' },
      respondents: [
        { id: 'r1', name: 'A', role: 'PM', layer: 'X', concept },
        { id: 'r2', name: 'B', role: 'Dev', layer: 'Y', concept: null },
      ],
      diffItems: null,
    })
    expect(feed.layouts).toHaveLength(1)
    expect(feed.synthesis).toBeNull()
  })
  it('builds synthesis when diff items exist', () => {
    const feed = buildFigmaFeed({
      session: { id: 's1', projectName: 'P', status: 'diffed' },
      respondents: [{ id: 'r1', name: 'A', role: 'PM', layer: 'X', concept }],
      diffItems: [{ type: 'aligned', text: 'x' }],
    })
    expect(feed.synthesis?.items).toHaveLength(1)
  })
})
```

- [ ] **Step 3: Run tests, expect PASS**

```bash
npx vitest run test/figma-mapping.test.ts
```
Expected: 3 passing.

- [ ] **Step 4: Commit**

```bash
git add -A && git commit -m "spec 09 (replaced): figma-mapping helper + tests"
```

---

## Task 11: Realtime dashboard (build pack spec 08)

**Files:**
- Create: `app/dashboard/[sessionId]/page.tsx`, `app/dashboard/[sessionId]/dashboard.module.css`

- [ ] **Step 1: Create `app/dashboard/[sessionId]/dashboard.module.css`**

```css
.wrap { max-width: 1100px; margin: 0 auto; padding: 2.5rem 1.25rem 6rem; }
.h1 { font-family: var(--font-serif); font-size: 28px; margin-bottom: .25rem; }
.chips { display: flex; gap: .5rem; flex-wrap: wrap; margin: 1rem 0 2rem; }
.grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(280px, 1fr)); gap: 1rem; }
.cardH { font-family: var(--font-serif); font-size: 18px; margin-bottom: .25rem; }
.k { font-family: var(--font-mono); font-size: 10px; text-transform: uppercase; color: var(--text-3); margin-top: .6rem; }
.diff { margin-top: 2.5rem; display: grid; gap: .5rem; }
.diffItem { display: flex; gap: .6rem; align-items: flex-start; }
.empty { text-align: center; color: var(--text-2); padding: 3rem 0; }
</style>
```
(Remove the stray `</style>` line — CSS modules need no closing tag. Final line is `.empty {...}`.)

- [ ] **Step 2: Create `app/dashboard/[sessionId]/page.tsx`**

```tsx
'use client'
import { useEffect, useState, use, useCallback } from 'react'
import { createClient } from '@/lib/supabase-browser'
import type { Concept, DiffItem } from '@/types'
import s from './dashboard.module.css'

interface Card { respondentId: string; name: string; role: string; concept: Concept }

export default function Dashboard({ params }: { params: Promise<{ sessionId: string }> }) {
  const { sessionId } = use(params)
  const [cards, setCards] = useState<Card[]>([])
  const [diff, setDiff] = useState<DiffItem[] | null>(null)
  const sb = createClient()

  const load = useCallback(async () => {
    const { data: rows } = await sb
      .from('respondents')
      .select('id, name, role, concepts(concept_json)')
      .eq('session_id', sessionId)
    setCards(((rows ?? []) as any[])
      .filter(r => r.concepts?.[0]?.concept_json)
      .map(r => ({ respondentId: r.id, name: r.name, role: r.role, concept: r.concepts[0].concept_json })))
    const { data: d } = await sb.from('diffs').select('items').eq('session_id', sessionId).maybeSingle()
    setDiff((d?.items as DiffItem[]) ?? null)
  }, [sessionId, sb])

  useEffect(() => {
    load()
    const ch = sb
      .channel(`session-${sessionId}`)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'concepts', filter: `session_id=eq.${sessionId}` }, load)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'diffs', filter: `session_id=eq.${sessionId}` }, load)
      .subscribe()
    return () => { sb.removeChannel(ch) }
  }, [sessionId, load, sb])

  return (
    <div className={s.wrap}>
      <h1 className={s.h1}>Workshop dashboard</h1>
      <div className={s.chips}>{cards.map(c => <span key={c.respondentId} className="chip selected">{c.name} · {c.role}</span>)}</div>

      {cards.length === 0 && <div className={s.empty}>No concepts yet. Share the brief links and they’ll appear here live.</div>}
      <div className={s.grid}>
        {cards.map(c => (
          <div key={c.respondentId} className="card">
            <div className={s.cardH}>{c.concept.hero.headline}</div>
            <p className="muted">{c.concept.hero.sub}</p>
            <div className={s.k}>Scroll structure</div>
            <ol style={{ paddingLeft: 18 }}>{c.concept.scrollStructure.map(x => <li key={x.order}>{x.section}</li>)}</ol>
            <div className={s.k}>Aesthetic</div><div>{c.concept.visualSystem.aesthetic}</div>
            <div className={s.k}>Above-fold priority</div><div>{c.concept.conversionLogic.aboveFoldPriority}</div>
          </div>
        ))}
      </div>

      <div className={s.diff}>
        <h2 className="serif" style={{ fontSize: 20 }}>Diff</h2>
        {!diff && <div className={s.empty}>{cards.length < 2 ? 'Need at least 2 concepts before a diff can be generated.' : 'No diff yet — run it from /admin.'}</div>}
        {diff?.map((it, i) => (
          <div key={i} className={s.diffItem}>
            <span className={`badge badge-${it.type}`}>{it.type}</span>
            <span>{it.text}{it.respondents?.length ? <span className="hint"> — {it.respondents.join(', ')}</span> : null}</span>
          </div>
        ))}
      </div>
    </div>
  )
}
```

- [ ] **Step 3: Verify (DoD spec 08)**

Open `http://localhost:3000/dashboard/<SESSION_ID>`. Confirm both concept cards render and the diff panel shows items grouped by type with tensions naming respondents. In another browser tab/window, submit a new brief for the same session — a new concept card should appear **without manual refresh** (realtime). Re-run the diff from `/admin` and confirm the panel updates live. Empty states show with 0 or 1 concept.

> If realtime does not fire: confirm Database -> Replication is enabled for `concepts` and `diffs` (Task 2 Step 2). If RLS blocks the anon read, document it and switch the dashboard reads to a server route (`GET /api/sessions/[id]/snapshot`) — note the decision in RUNBOOK.

- [ ] **Step 4: Commit**

```bash
git add -A && git commit -m "spec 08: realtime workshop dashboard"
```

---

## Task 12: Figma feed endpoint + CORS (replaces build pack spec 09, part 2)

**Files:**
- Create: `app/api/figma-feed/route.ts`

- [ ] **Step 1: Create `app/api/figma-feed/route.ts`**

Token-gated, read-only, CORS-enabled (the request comes from the Figma plugin iframe, origin `null`).
```ts
import { NextResponse } from 'next/server'
import { createServerClient } from '@/lib/supabase-server'
import { buildFigmaFeed } from '@/lib/figma-mapping'
import type { Concept, DiffItem, SessionStatus } from '@/types'

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, OPTIONS',
  'Access-Control-Allow-Headers': 'content-type',
}

export async function OPTIONS() {
  return new NextResponse(null, { status: 204, headers: CORS })
}

export async function GET(req: Request) {
  try {
    const url = new URL(req.url)
    const sessionId = url.searchParams.get('sessionId')
    const token = url.searchParams.get('token')
    if (!sessionId || !token) {
      return NextResponse.json({ error: 'Missing sessionId or token' }, { status: 400, headers: CORS })
    }

    const sb = createServerClient()
    const { data: tok } = await sb
      .from('invite_tokens')
      .select('id')
      .eq('session_id', sessionId)
      .eq('token', token)
      .gt('expires_at', new Date().toISOString())
      .maybeSingle()
    if (!tok) return NextResponse.json({ error: 'Invalid or expired token' }, { status: 403, headers: CORS })

    const { data: session } = await sb
      .from('sessions').select('id, project_name, status').eq('id', sessionId).single()
    if (!session) return NextResponse.json({ error: 'Session not found' }, { status: 404, headers: CORS })

    const { data: rows } = await sb
      .from('respondents')
      .select('id, name, role, layer, concepts(concept_json)')
      .eq('session_id', sessionId)
    const respondents = ((rows ?? []) as any[]).map(r => ({
      id: r.id, name: r.name, role: r.role, layer: r.layer,
      concept: (r.concepts?.[0]?.concept_json ?? null) as Concept | null,
    }))

    const { data: diffRow } = await sb.from('diffs').select('items').eq('session_id', sessionId).maybeSingle()
    const diffItems = (diffRow?.items as DiffItem[] | undefined) ?? null

    const feed = buildFigmaFeed({
      session: { id: session.id, projectName: session.project_name, status: session.status as SessionStatus },
      respondents, diffItems,
    })
    return NextResponse.json(feed, { headers: CORS })
  } catch (err) {
    console.error('[/api/figma-feed]', err)
    return NextResponse.json({ error: 'Failed to build feed' }, { status: 500, headers: CORS })
  }
}
```

- [ ] **Step 2: Verify**

```bash
curl -s "http://localhost:3000/api/figma-feed?sessionId=<SESSION_ID>&token=<TOKEN>" | head -c 800
curl -s -o /dev/null -w "%{http_code}\n" "http://localhost:3000/api/figma-feed?sessionId=<SESSION_ID>&token=NOPE"
```
Expected: first returns a `FigmaFeed` JSON with `session`, `layouts` (one per concept, sections sorted), and `synthesis` (items if a diff exists, else null). Second prints `403`.

- [ ] **Step 3: Commit**

```bash
git add -A && git commit -m "spec 09 (replaced): figma-feed endpoint with CORS"
```

---

## Task 13: Hardening pass (build pack spec 10, checklist)

**Files:** various (fixes as found)

- [ ] **Step 1: Build + typecheck + lint + tests**

```bash
npm run typecheck && npm run build && npm run lint && npm run test
```
Expected: all succeed. Fix any type/lint errors inline (document any intentional lint exceptions).

- [ ] **Step 2: Secret-leak check**

```bash
npm run build
grep -rn "service_role\|sk-ant" .next/static 2>/dev/null || echo "NO SECRETS IN CLIENT BUNDLE"
```
Expected: `NO SECRETS IN CLIENT BUNDLE`. If anything matches, a server-only import leaked into a client component — fix before continuing.

- [ ] **Step 3: Error-path spot checks**

```bash
curl -s -o /dev/null -w "%{http_code}\n" -X POST http://localhost:3000/api/generate -H 'content-type: application/json' -d '{}'   # 400
curl -s -o /dev/null -w "%{http_code}\n" -X POST http://localhost:3000/api/diff -H 'content-type: application/json' -d '{"sessionId":"00000000-0000-0000-0000-000000000000"}'  # 400 (no concepts)
```
Expected: structured JSON errors, never an HTML 500 page.

- [ ] **Step 4: Commit**

```bash
git add -A && git commit -m "spec 10: hardening (build/lint/typecheck/secret-scan green)"
```

---

## Task 14: Manual end-to-end test + RUNBOOK (build pack spec 10, E2E + docs)

**Files:**
- Create: `RUNBOOK.md`

- [ ] **Step 1: Full two-stakeholder E2E (manual, run it yourself)**

1. `/admin`: create a session with 2 emails -> confirm 2 links.
2. Open link 1 -> complete identity + all 8 sections -> submit -> done screen shows hero. No console errors. Confirm respondent + concept rows in Supabase.
3. Open link 2 (separate window) with deliberately different answers -> submit.
4. `/dashboard/<id>`: both concept cards render; card 2 appeared without refresh (realtime); diff panel populates after running diff; tensions name the right people.
5. Run diff from `/admin` if not already.
6. `curl` the `figma-feed` for the session -> confirm `layouts` has 2 entries + `synthesis` populated. (Figma rendering itself is Sub-project B.)

Fix anything that breaks before writing the runbook.

- [ ] **Step 2: Write `RUNBOOK.md`**

```markdown
# UX Brief — Runbook

## What this is
Multi-stakeholder UX questionnaire -> per-stakeholder Claude concept -> cross-stakeholder
diff -> realtime dashboard -> read-only feed for the Figma plugin (Sub-project B).

## Env vars (.env.local)
- ANTHROPIC_API_KEY — server-side only.
- NEXT_PUBLIC_SUPABASE_URL, NEXT_PUBLIC_SUPABASE_ANON_KEY — client-safe.
- SUPABASE_SERVICE_ROLE_KEY — server-side only (bypasses RLS).
- NEXT_PUBLIC_APP_URL — base URL for generated magic links.

## First-time setup
1. `npm install`
2. Fill `.env.local` (copy from `.env.local.example`).
3. Supabase SQL Editor: run `supabase/schema.sql`.
4. Supabase Database -> Replication: enable `concepts` and `diffs` (realtime).

## Run locally
- `npm run dev` -> http://localhost:3000
- Tests: `npm run test`  ·  Typecheck: `npm run typecheck`  ·  Build: `npm run build`

## Create a session
1. Go to /admin, enter project name, your name, stakeholder emails (one per line).
2. Share each generated link. Stakeholders open them, fill the questionnaire, get a concept.
3. At >=2 concepts the session becomes ready_to_diff; click "Run diff".
4. Watch /dashboard/<sessionId> (realtime).
5. Figma: open the companion plugin (Sub-project B), enter the session id + a token.

## Deploy to Vercel
1. Push to a Git remote; import the repo in Vercel.
2. Set the same env vars in Vercel project settings.
3. Set NEXT_PUBLIC_APP_URL to the deployed URL so magic links point to prod.

## Known v1 limitations
- /admin is unauthenticated (internal-URL trust; TODO: Supabase Auth allowlist).
- Invite tokens are not marked "used" — stakeholders can re-submit (overwrites their concept).
- Realtime requires the replication toggle above.
```

- [ ] **Step 3: Commit (DoD spec 10 / whole-project DoD)**

```bash
git add -A && git commit -m "spec 10: E2E verified + RUNBOOK"
```

---

## Self-Review (completed during authoring)

- **Spec coverage:** Design §2 changes — model `claude-sonnet-4-6` (Task 4, `lib/anthropic.ts`), dropped Figma env vars (Task 1 Step 5), spec 09 replaced by feed + mapping (Tasks 10, 12). Build pack specs 01–08, 10 -> Tasks 1–9, 11, 13–14. Contract types (`LayoutSpec`/`SynthesisSpec`/`FigmaFeed`) defined in Task 1 Step 9 and consumed in Tasks 10/12. Realtime replication called out in Task 2 + Task 11.
- **Deferred (documented, not gaps):** token "used" flag (Task 5 — default not-used, documented in RUNBOOK); dashboard RLS fallback to a server route (Task 11 note); plugin write-back of `figma_node_id`/status is best-effort and lives in Sub-project B.
- **Type consistency:** `MODEL`, `anthropic()`, `textOf()` defined once (Task 4) and reused (Tasks 4, 7). `buildFigmaFeed`/`conceptToLayoutSpec` signatures match between Task 10 definition, Task 10 tests, and Task 12 caller. `FigmaFeed` shape matches the design §3 contract.
```
