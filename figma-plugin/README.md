# UX Brief → Figma plugin

Builds real homepage mockups in Figma from a UX Brief session (Sub-project B). For each
stakeholder it creates a Figma page with a 1440px desktop homepage frame (hero, numbered
section bands, palette swatches, conversion + open-tensions), plus a `⚡ Synthesis` page
rendering the cross-stakeholder diff (aligned = green, tension = red, priority = blue).

## Install (development mode)
1. `cd figma-plugin && npm install && npm run build` (produces `code.js`; it's also committed).
2. Figma **desktop app** → menu → Plugins → Development → **Import plugin from manifest…**
   → select `figma-plugin/manifest.json`.
3. Run it: Plugins → Development → "UX Brief → Figma".

## Use
1. Open any Figma file and run the plugin.
2. Enter:
   - **App URL** — where the web app runs (e.g. `http://localhost:3000` or your Vercel URL).
   - **Session ID** — the session's UUID (from `/admin` or a magic link).
   - **Token** — a valid invite token for that session (the `token` query param in a magic link).
3. Click **Fetch & build** → one page per stakeholder + a synthesis page appear in the file.

## How it works
- `ui.html` (iframe) does the network call — `GET {appUrl}/api/figma-feed?sessionId=&token=`
  → `FigmaFeed` — then `postMessage`s it to the sandbox.
- `code.ts` (sandbox) receives the feed and builds nodes via `lib/build-page.ts`.
- esbuild bundles `code.ts` → `code.js` (`npm run build` / `npm run watch`).

## Contract
Consumes `FigmaFeed` from the web app. `types.ts` mirrors the web app's `types/index.ts`
(`LayoutSpec` / `SynthesisSpec` / `FigmaFeed`) — **keep them in sync**; if the web app
changes the feed shape, update `types.ts` here too. `sample-feed.json` is a fixture matching
the contract for offline development of `lib/build-page.ts`.

## Tests
`npm run test` runs the `hexToRgb` unit test (the only headlessly-testable unit; the
figma-node builders are exercised by running the plugin inside Figma).

## v1 limitations
- Development-mode plugin (not published to the Figma community).
- Structured-layout fidelity (real frames, type, color, proportions) — **not** an
  art-directed, pixel-perfect comp. Desktop (1440px) only.
- Fonts: uses the concept's named fonts when available in the Figma file, else falls back to
  Inter (`loadFontAsync`).
- `manifest.json` `networkAccess.allowedDomains` is `["*"]` so any user-entered App URL
  works in dev. Tighten to your deployed origin before sharing the plugin.

## Future (Tier 2 — not built)
- Write `figma_node_id` + session status back to the app after export.
- Real component instances + Figma variables driven by the concept's design tokens.
- A mobile (390px) frame alongside the desktop layout.
- The concept→layout mapping lives in the web app's `lib/figma-mapping.ts` (producing the
  feed) and `lib/build-page.ts` here (consuming it), so a future richer renderer can reuse
  the same `LayoutSpec` contract.
