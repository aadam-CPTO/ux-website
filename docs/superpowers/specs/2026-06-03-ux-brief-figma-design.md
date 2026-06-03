# UX Brief → Figma — Design Spec

**Date:** 2026-06-03
**Status:** Approved for planning
**Repo:** `~/Sites/ux-brief`

## 1. Summary

A collaborative tool where multiple stakeholders each complete the same structured
questionnaire about a website design. Each submission is sent to Claude, which generates
a structured **concept** (hero, scroll structure, visual system, conversion logic, open
tensions). Once two or more concepts exist, a second Claude call produces a **diff**
(alignments, tensions, workshop priorities) across all stakeholders. A companion **Figma
plugin** then builds a **real visual homepage mockup** for each stakeholder's concept,
plus a synthesis page from the diff.

The product insight (unchanged from the original build pack): stakeholder input is
immediately visualized as a concept they can react to. This spec extends that pack in one
major way — the Figma output is a **real laid-out design**, not a text brief.

## 2. Relationship to the build pack

The provided build pack (`CLAUDE.md` + specs 01–10 + `reference/`) is the **baseline**.
This spec **adopts it** for the web app with three deliberate changes, and **adds** a
second sub-project (the Figma plugin) that replaces the pack's REST-based export.

### Changes from the pack
1. **Model modernization.** The pack hardcodes `claude-sonnet-4-20250514`. Use a current
   model — **`claude-sonnet-4-6`** — for both the concept and diff generation calls.
   Server-side only; everything else about those routes is unchanged. Keep the model id
   in a single constant (e.g. `lib/anthropic.ts` `MODEL`) so it is not duplicated.
2. **Spec 09 (Figma export) is replaced.** The web app does **not** POST to the Figma
   REST API. Instead it exposes a read-only **feed endpoint** the plugin pulls from
   (§5.3). The pack's `FIGMA_ACCESS_TOKEN` / `FIGMA_FILE_KEY` env vars and the
   `figma-api` dependency are dropped.
3. **`concepts.figma_node_id`** is still written, but **by the plugin** reporting back
   (optional, best-effort), not by a server route. Status transition to
   `exported_to_figma` is triggered by the plugin calling a small mark-exported endpoint
   (§5.3), or left manual in v1 if that proves fiddly — decide during implementation and
   document the choice.

Everything else in the pack — hard rules (server-side key, incremental build, single
source of truth for types and questionnaire, try/catch on every route, defensive parsing
of Claude output), the Supabase schema, the questionnaire sections, the prompt logic, the
design tokens — is **carried over as-is**.

## 3. Architecture

Two sub-projects with a versioned JSON contract between them. Either can be built and
tested against a fixed sample of the contract without the other running.

```
┌─────────────────────────────────────────────┐         ┌────────────────────────────┐
│  SUB-PROJECT A — Web app (Next.js 15)         │         │ SUB-PROJECT B — Figma plugin │
│                                               │         │  (runs inside Figma)         │
│  /brief/[sessionId]   stakeholder questionnaire│        │                              │
│  /admin               sessions + magic links   │        │  UI: enter sessionId + token │
│  /dashboard/[id]      realtime concepts + diff  │        │       ↓                      │
│                                               │         │  fetch feed ───────────────┐ │
│  API (server-side, Anthropic key never leaves):│ <──────┼── GET /api/figma-feed       │ │
│   /api/generate       concept (Claude)         │  feed   │       ?sessionId=&token=    │ │
│   /api/diff           diff (Claude)            │  JSON   │       ↓                      │
│   /api/sessions...    create/list/validate     │ ──────> │  LayoutSpec[] (per concept) │ │
│   /api/figma-feed     read-only LayoutSpec feed │        │       ↓                      │
│                                               │         │  build real Figma nodes:     │
│  Supabase: sessions, respondents, concepts,    │        │   - page per stakeholder     │
│            diffs, invite_tokens                │         │   - 1440px homepage frame    │
│  lib/figma-mapping.ts: Concept → LayoutSpec    │ ───────>│   - synthesis page from diff │
└─────────────────────────────────────────────┘ shared   └────────────────────────────┘
                                                  contract
```

### The contract: `LayoutSpec`
A versioned, plugin-friendly shape derived from `Concept` + `Diff`. Produced by
`lib/figma-mapping.ts` in the web app and consumed by the plugin's node builder. Defining
it explicitly is what makes the two halves independent.

```ts
// shared shape (lives in web app types; mirrored in plugin)
interface LayoutSpec {
  version: 1
  respondentId: string
  stakeholder: { name: string; role: string; layer: string }
  page: {                       // one Figma page per stakeholder
    hero: { headline: string; sub: string; cta: string; visual: string; layout: string }
    sections: { order: number; section: string; rationale: string }[]
    palette: { name: string; hex: string; role: string }[]
    typography: { primary: string; accent: string }
    conversion: { aboveFoldPriority: string; trustSignals: string; mobileDelta: string }
    openTensions: string[]
  }
}

interface SynthesisSpec {
  version: 1
  sessionId: string
  projectName: string
  items: { type: 'aligned' | 'tension' | 'priority'; text: string; respondents?: string[] }[]
}

interface FigmaFeed {
  session: { id: string; projectName: string; status: string }
  layouts: LayoutSpec[]         // one per respondent that has a concept
  synthesis: SynthesisSpec | null  // null if <2 concepts / no diff yet
}
```

The `Concept` schema from the build pack is already sufficient to drive a stacked
homepage layout; `figma-mapping.ts` is mostly a structural re-shape, not new content
generation.

## 4. Sub-project A — Web app

Built per build-pack specs 01–08 and 10, with the §2 changes. Summary of units:

- **01 Scaffold + env + types.** Next.js 15 App Router, TS, plain CSS modules. Copy
  `reference/types.ts` → `types/index.ts`, **add** `LayoutSpec`/`SynthesisSpec`/`FigmaFeed`.
  Env drops the Figma keys; keeps Anthropic + Supabase + `NEXT_PUBLIC_APP_URL`.
- **02 Supabase.** Run `reference/schema.sql` (unchanged). Browser + server clients.
  Enable realtime on `concepts` and `diffs`.
- **03 Questionnaire model.** Copy `reference/sections.ts` → `lib/sections.ts`. Verify
  every field id maps to an `Answers` key (throwaway assertion script, then delete).
- **04 Concept generation.** `lib/prompts.ts` (from reference), `lib/anthropic.ts` with
  `MODEL = 'claude-sonnet-4-6'`, `POST /api/generate`. Defensive parse, upsert, status
  bump to `ready_to_diff` at threshold.
- **05 Brief page.** Endpoints first (`validate-token`, `respondents`), verified, then the
  multi-step client page. **This is the historically fragile seam — endpoints are
  first-class, verified before the page.**
- **06 Diff generation.** `POST /api/diff` across concepts; upsert one diff per session.
- **07 Admin.** `POST/GET /api/sessions`, `/admin` page: create session → magic links;
  sessions list with status + counts + actions. Unauthenticated v1 (TODO comment for prod
  gating).
- **08 Realtime dashboard.** `/dashboard/[sessionId]`: concepts grid + diff panel,
  subscribed to Supabase realtime on `concepts` and `diffs`. Empty states handled.
- **09′ Figma feed (replaces pack 09).** See §5.3.
- **10 E2E + hardening.** Full manual two-stakeholder run; hardening checklist; `RUNBOOK.md`.

## 5. Sub-project B — Figma plugin

A **development/internal** plugin (local `manifest.json`, loaded via Figma → Plugins →
Development → Import from manifest). No publishing required for v1.

### 5.1 Structure
```
figma-plugin/
  manifest.json     // name, main, ui, networkAccess.allowedDomains = [APP_URL]
  code.ts           // plugin sandbox: receives LayoutSpec, builds nodes (Figma API)
  ui.html           // iframe UI: sessionId + token inputs, fetch, status, "Build" button
  build.(ts|esbuild) // bundle code.ts + ui to plugin-loadable JS
  lib/build-page.ts  // LayoutSpec → Figma nodes (the fiddly part; isolated + unit-shaped)
  sample-feed.json   // fixed FigmaFeed fixture for building/testing without the web app
```

### 5.2 Flow
1. User opens plugin in a Figma file. Enters **session ID** + **token** (from an admin
   magic link, or a dedicated read token shown in `/admin`).
2. UI `fetch`es `GET {APP_URL}/api/figma-feed?sessionId=…&token=…` → `FigmaFeed`.
   `allowedDomains` in the manifest must include `APP_URL`.
3. `code.ts` iterates `layouts`: for each, creates a **Figma page** named
   `${name} · ${role}` and builds a **1440px-wide desktop homepage frame** with vertical
   auto-layout:
   - **Hero** block: large headline (serif/accent type from `typography`), sub, a CTA
     button shape, a placeholder visual rectangle filled with a palette color. Real
     proportions (e.g. ~720px tall).
   - **Section blocks**, one per `sections[]` entry, in order: numbered band with the
     section name as a heading and rationale as body, alternating background fills drawn
     from the palette.
   - **Visual-system strip**: palette swatches (rectangles + hex labels) + type sample.
   - **Conversion + open-tensions** notes block.
   Colors come from `palette[].hex`; type uses available Figma fonts mapped from the
   concept's `typography` (fall back to Inter if the named font is unavailable — load
   fonts with `figma.loadFontAsync`).
4. Builds a final **`⚡ Synthesis`** page from `synthesis.items`: aligned (green),
   tension (red, with respondent names), priority (blue) as labeled blocks.
5. (Optional, best-effort) plugin POSTs created page node ids back so
   `concepts.figma_node_id` and session status can update. If this proves fiddly, skip in
   v1 and document.

### 5.3 Feed endpoint (web app side, replaces pack spec 09)
`GET /api/figma-feed?sessionId=…&token=…`
- Validate the token against `invite_tokens` for that session (same logic as
  `validate-token`; read access). Reject with a clean 401/403 JSON on failure — never
  leak data without a valid token.
- Fetch respondents + concepts + diff; build `FigmaFeed` via `lib/figma-mapping.ts`.
- Return `FigmaFeed`. try/catch + `[/api/figma-feed]` log + structured error.
- CORS: must allow the Figma plugin origin (`null`/`https://www.figma.com`) — set
  appropriate `Access-Control-*` headers since the request comes from the plugin iframe.

Optional `POST /api/figma-mark-exported` `{ sessionId, token, nodeIds }` to record
`figma_node_id`s and set status `exported_to_figma`.

### 5.4 Fidelity target
"Real mockup" = a **clean, structured homepage layout** — real frames, auto-layout,
actual type and color from the concept, believable proportions and hierarchy. **Not** an
art-directed, pixel-perfect comp. Desktop-first; a mobile (390px) frame is a **stretch
goal**, not v1-blocking.

## 6. Data flow (end to end)

1. Facilitator creates a session in `/admin` → N magic links (one per stakeholder email).
2. Each stakeholder opens their link → questionnaire → `POST /api/respondents` (save) →
   `POST /api/generate` (Claude concept) → sees their concept.
3. At ≥2 concepts, session becomes `ready_to_diff`; `POST /api/diff` (manual or
   triggered) produces the diff. `/dashboard/[id]` shows concepts + diff live.
4. Anyone with the session + token opens the Figma plugin → fetches the feed → builds
   per-stakeholder mockups + synthesis page in the open Figma file.

## 7. Error handling & security

- Anthropic key server-side only; never `NEXT_PUBLIC_`, never in `app/` except
  `process.env` in server routes. Verified in hardening (search bundles for `sk-ant`).
- Every API route: try/catch, route-tagged `console.error`, structured `{ error }` + non-200.
- All external input (client bodies, Claude JSON, feed token) parsed/validated at the
  boundary. Claude JSON: strip fences, parse in try/catch, throw on failure (no half objects).
- Feed endpoint requires a valid, unexpired token; no token → no data.
- Supabase: service-role key only in server routes; browser uses anon key + RLS for the
  dashboard reads (or read via a server route if RLS blocks — decide per table, document).

## 8. Testing

- **A:** the pack's spec-by-spec DoD gates + the spec 10 manual two-stakeholder E2E.
  Endpoint seams (05) verified before their page. `npm run build` + `typecheck` + `lint`.
- **B:** build `lib/build-page.ts` against `sample-feed.json` first (no web app needed),
  load the plugin in a real Figma file, confirm pages/frames render with correct content,
  then run against the live feed. The contract (`FigmaFeed`) is the test boundary.

## 9. Build order

1. Sub-project A, specs 01→08, then 09′ (feed endpoint), then 10 hardening — verify each
   DoD before moving on (the pack's core discipline; last attempt broke by building all
   then testing).
2. Sub-project B against `sample-feed.json`, then against the live feed.

## 10. Known v1 limitations

- `/admin` is unauthenticated (internal-URL trust; TODO for prod auth).
- Figma plugin is development-mode / unpublished; loaded via local manifest.
- Mockup is structured-layout fidelity, not art-directed. Mobile frame is a stretch goal.
- Plugin → web write-back (`figma_node_id`, status) is best-effort/optional in v1.
- Estimated effort exceeds the 4–6h window (full A + B); overflow into a second session
  is expected and accepted.
