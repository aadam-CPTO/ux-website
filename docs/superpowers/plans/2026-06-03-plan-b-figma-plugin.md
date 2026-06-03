# UX Brief Figma Plugin (Sub-project B) — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A development-mode Figma plugin that fetches a session's `FigmaFeed` from the web app (Sub-project A) and builds a real desktop homepage mockup (one Figma page per stakeholder) plus a synthesis page from the diff.

**Architecture:** A Figma plugin has two halves: a sandboxed `code.ts` (runs in Figma's scene graph, creates nodes) and a `ui.html` iframe (can do network/`fetch`). The UI fetches `GET {APP_URL}/api/figma-feed?sessionId&token`, posts the `FigmaFeed` to `code.ts` via `postMessage`, and `code.ts` builds nodes via `lib/build-page.ts`. The plugin is loaded via a local `manifest.json` (Figma -> Plugins -> Development -> Import plugin from manifest) — no publishing.

**Tech Stack:** TypeScript, `@figma/plugin-typings`, `esbuild` (bundle `code.ts` -> `code.js`), plain HTML/JS for the iframe, Vitest for the one pure unit (`hexToRgb`).

**Prerequisite (gate before Task 4 — live fetch):** Sub-project A deployed (or running locally) with a working `GET /api/figma-feed` and at least one session that has concepts + a diff. Until then, build and test against `figma-plugin/sample-feed.json` (Task 2).

**The contract:** the `FigmaFeed` / `LayoutSpec` / `SynthesisSpec` shapes are defined in Sub-project A's `types/index.ts` (design spec §3). This plugin mirrors them in `figma-plugin/types.ts`. They MUST stay byte-identical to the web app's contract — if A changes the shape, update both.

---

## File Structure

```
ux-brief/
  figma-plugin/
    manifest.json        # plugin manifest (name, main, ui, networkAccess)
    package.json         # esbuild + figma typings + vitest
    tsconfig.json        # targets the figma plugin environment
    types.ts             # mirror of FigmaFeed/LayoutSpec/SynthesisSpec
    code.ts              # sandbox entry: receives feed, orchestrates building
    ui.html              # iframe: sessionId+token inputs, fetch, status, Build button
    lib/build-page.ts    # LayoutSpec -> Figma nodes; SynthesisSpec -> page; hexToRgb
    sample-feed.json     # fixed FigmaFeed fixture for offline build/testing
    test/hex.test.ts     # unit test for hexToRgb
    code.js              # build output (gitignored or committed; manifest points here)
```

---

## Task 1: Plugin scaffold (manifest, tsconfig, build)

**Files:**
- Create: `figma-plugin/package.json`, `figma-plugin/manifest.json`, `figma-plugin/tsconfig.json`, `figma-plugin/.gitignore`

- [ ] **Step 1: Create `figma-plugin/package.json`**

```json
{
  "name": "ux-brief-figma-plugin",
  "version": "0.1.0",
  "private": true,
  "scripts": {
    "build": "esbuild code.ts --bundle --outfile=code.js --target=es2017",
    "watch": "esbuild code.ts --bundle --outfile=code.js --target=es2017 --watch",
    "test": "vitest run"
  },
  "devDependencies": {
    "@figma/plugin-typings": "^1.100.0",
    "esbuild": "^0.24.0",
    "vitest": "^2.0.0"
  }
}
```

- [ ] **Step 2: Install**

```bash
cd ~/Sites/ux-brief/figma-plugin && npm install
```

- [ ] **Step 3: Create `figma-plugin/tsconfig.json`**

```json
{
  "compilerOptions": {
    "target": "es2017",
    "lib": ["es2017", "dom"],
    "strict": true,
    "typeRoots": ["./node_modules/@figma", "./node_modules/@types"],
    "moduleResolution": "node",
    "esModuleInterop": true
  }
}
```

- [ ] **Step 4: Create `figma-plugin/manifest.json`**

`allowedDomains` must include the web app origin. Use `["*"]` during local dev (any http/https), tighten to the deployed origin for sharing.
```json
{
  "name": "UX Brief → Figma",
  "id": "ux-brief-figma-plugin",
  "api": "1.0.0",
  "main": "code.js",
  "ui": "ui.html",
  "editorType": ["figma"],
  "networkAccess": {
    "allowedDomains": ["*"],
    "reasoning": "Fetches stakeholder concepts from the UX Brief web app feed endpoint."
  }
}
```

- [ ] **Step 5: Create `figma-plugin/.gitignore`**

```
node_modules/
```
(`code.js` is committed so the plugin loads without a build step on another machine; if you prefer, add `code.js` here and always build before loading.)

- [ ] **Step 6: Commit**

```bash
cd ~/Sites/ux-brief && git add -A && git commit -m "plugin: scaffold (manifest, tsconfig, esbuild)"
```

---

## Task 2: Contract mirror + sample fixture

**Files:**
- Create: `figma-plugin/types.ts`, `figma-plugin/sample-feed.json`

- [ ] **Step 1: Create `figma-plugin/types.ts`** (mirror of the web app contract)

```ts
export interface DiffItem { type: 'aligned' | 'tension' | 'priority'; text: string; respondents?: string[] }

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
  session: { id: string; projectName: string; status: string }
  layouts: LayoutSpec[]
  synthesis: SynthesisSpec | null
}
```

- [ ] **Step 2: Create `figma-plugin/sample-feed.json`** (offline test fixture matching the contract)

```json
{
  "session": { "id": "sample", "projectName": "Wisewell US Homepage v1", "status": "diffed" },
  "layouts": [
    {
      "version": 1,
      "respondentId": "r1",
      "stakeholder": { "name": "Aadam", "role": "CTO", "layer": "Layer 3 · UX + Performance + Tech" },
      "page": {
        "hero": { "headline": "Water you can finally trust", "sub": "Premium filtration for UAE homes.", "cta": "Start your trial", "visual": "Product on marble counter, soft daylight", "layout": "Split: copy left, product right" },
        "sections": [
          { "order": 1, "section": "Hero", "rationale": "Immediate value prop" },
          { "order": 2, "section": "Social proof", "rationale": "Reduce skepticism early" },
          { "order": 3, "section": "How it works", "rationale": "Educate before pricing" },
          { "order": 4, "section": "Pricing", "rationale": "Only after trust" }
        ],
        "palette": [
          { "name": "Ink", "hex": "#1a1a18", "role": "Text" },
          { "name": "Aqua", "hex": "#3BA7C4", "role": "Primary accent" },
          { "name": "Mist", "hex": "#EAF4F7", "role": "Section background" }
        ],
        "typography": { "primary": "DM Serif Display", "accent": "DM Mono" },
        "conversion": { "aboveFoldPriority": "Headline + product + CTA", "trustSignals": "Lab badges below hero", "mobileDelta": "Sticky CTA bar" },
        "openTensions": ["Subscription vs one-time pricing emphasis"]
      }
    },
    {
      "version": 1,
      "respondentId": "r2",
      "stakeholder": { "name": "Sara", "role": "Brand Lead", "layer": "Layer 1 · Brand + SEO" },
      "page": {
        "hero": { "headline": "Pure, by design", "sub": "The water ritual, elevated.", "cta": "Explore the range", "visual": "Editorial lifestyle shot", "layout": "Full-bleed image, centered copy" },
        "sections": [
          { "order": 1, "section": "Hero", "rationale": "Brand-led emotion first" },
          { "order": 2, "section": "Story", "rationale": "Why Wisewell exists" },
          { "order": 3, "section": "Product trio", "rationale": "Show range" }
        ],
        "palette": [
          { "name": "Charcoal", "hex": "#222224", "role": "Text" },
          { "name": "Sand", "hex": "#E7E1D6", "role": "Background" },
          { "name": "Forest", "hex": "#1D9E75", "role": "Accent" }
        ],
        "typography": { "primary": "DM Serif Display", "accent": "Instrument Sans" },
        "conversion": { "aboveFoldPriority": "Brand emotion + single CTA", "trustSignals": "Press logos", "mobileDelta": "Stack hero copy under image" },
        "openTensions": ["Brand emotion vs conversion directness"]
      }
    }
  ],
  "synthesis": {
    "version": 1,
    "sessionId": "sample",
    "projectName": "Wisewell US Homepage v1",
    "items": [
      { "type": "aligned", "text": "Both lead with a single hero CTA", "respondents": ["Aadam", "Sara"] },
      { "type": "tension", "text": "Aadam prioritizes conversion directness; Sara prioritizes brand emotion above the fold", "respondents": ["Aadam", "Sara"] },
      { "type": "priority", "text": "Decision 1: Is the hero conversion-led or brand-led?", "respondents": [] }
    ]
  }
}
```

- [ ] **Step 3: Commit**

```bash
cd ~/Sites/ux-brief && git add -A && git commit -m "plugin: contract mirror + sample feed fixture"
```

---

## Task 3: Node builder (`lib/build-page.ts`) + hexToRgb test

**Files:**
- Create: `figma-plugin/lib/build-page.ts`, `figma-plugin/test/hex.test.ts`

- [ ] **Step 1: Write the `hexToRgb` test** (`figma-plugin/test/hex.test.ts`)

```ts
import { describe, it, expect } from 'vitest'
import { hexToRgb } from '../lib/build-page'

describe('hexToRgb', () => {
  it('parses #rrggbb to 0..1 floats', () => {
    expect(hexToRgb('#ffffff')).toEqual({ r: 1, g: 1, b: 1 })
    expect(hexToRgb('#000000')).toEqual({ r: 0, g: 0, b: 0 })
  })
  it('handles missing # and 3-digit shorthand', () => {
    expect(hexToRgb('fff')).toEqual({ r: 1, g: 1, b: 1 })
  })
  it('falls back to mid-grey on garbage', () => {
    expect(hexToRgb('not-a-color')).toEqual({ r: 0.5, g: 0.5, b: 0.5 })
  })
})
```

- [ ] **Step 2: Run the test, expect FAIL** (module not yet created)

```bash
cd ~/Sites/ux-brief/figma-plugin && npx vitest run test/hex.test.ts
```
Expected: FAIL — cannot find `../lib/build-page`.

- [ ] **Step 3: Create `figma-plugin/lib/build-page.ts`**

```ts
import type { LayoutSpec, SynthesisSpec } from '../types'

export function hexToRgb(hex: string): RGB {
  let h = hex.trim().replace(/^#/, '')
  if (h.length === 3) h = h.split('').map(c => c + c).join('')
  if (!/^[0-9a-fA-F]{6}$/.test(h)) return { r: 0.5, g: 0.5, b: 0.5 }
  return {
    r: parseInt(h.slice(0, 2), 16) / 255,
    g: parseInt(h.slice(2, 4), 16) / 255,
    b: parseInt(h.slice(4, 6), 16) / 255,
  }
}

const FALLBACK_FONT: FontName = { family: 'Inter', style: 'Regular' }
const FALLBACK_BOLD: FontName = { family: 'Inter', style: 'Bold' }

// Load a font, falling back to Inter if the named family/style is unavailable.
async function safeFont(family: string, style: string): Promise<FontName> {
  const want: FontName = { family, style }
  try { await figma.loadFontAsync(want); return want }
  catch {
    const fb = style.toLowerCase().includes('bold') ? FALLBACK_BOLD : FALLBACK_FONT
    await figma.loadFontAsync(fb); return fb
  }
}

function fill(node: GeometryMixin & MinimalFillsMixin, hex: string) {
  node.fills = [{ type: 'SOLID', color: hexToRgb(hex) }]
}

async function textNode(chars: string, size: number, font: FontName, hex: string): Promise<TextNode> {
  const t = figma.createText()
  t.fontName = font
  t.fontSize = size
  t.characters = chars
  t.fills = [{ type: 'SOLID', color: hexToRgb(hex) }]
  t.textAutoResize = 'HEIGHT'
  return t
}

const WIDTH = 1440
const PAD = 96

// Build one stakeholder homepage frame on a dedicated page. Returns the page node id.
export async function buildStakeholderPage(spec: LayoutSpec): Promise<string> {
  const page = figma.createPage()
  page.name = `${spec.stakeholder.name} · ${spec.stakeholder.role}`
  figma.currentPage = page

  const inkHex = spec.page.palette[0]?.hex ?? '#1a1a18'
  const accentHex = spec.page.palette.find(p => /accent|primary/i.test(p.role))?.hex ?? spec.page.palette[1]?.hex ?? '#3BA7C4'
  const mistHex = spec.page.palette.find(p => /background|section|mist/i.test(p.role))?.hex ?? '#EAF4F7'

  const serif = await safeFont(spec.page.typography.primary, 'Regular')
  const sans = await safeFont('Inter', 'Regular')
  const mono = await safeFont(spec.page.typography.accent, 'Regular')

  const root = figma.createFrame()
  root.name = 'Homepage'
  root.resize(WIDTH, 100)
  root.layoutMode = 'VERTICAL'
  root.primaryAxisSizingMode = 'AUTO'
  root.counterAxisSizingMode = 'FIXED'
  root.itemSpacing = 0
  fill(root, '#ffffff')

  // --- Hero ---
  const hero = figma.createFrame()
  hero.name = 'Hero'; hero.resize(WIDTH, 720)
  hero.layoutMode = 'VERTICAL'; hero.primaryAxisSizingMode = 'FIXED'; hero.counterAxisSizingMode = 'FIXED'
  hero.primaryAxisAlignItems = 'CENTER'; hero.paddingLeft = PAD; hero.paddingRight = PAD; hero.itemSpacing = 20
  fill(hero, mistHex)
  const eyebrow = await textNode((spec.page.hero.layout || 'HERO').toUpperCase(), 13, mono, accentHex)
  const headline = await textNode(spec.page.hero.headline, 64, serif, inkHex); headline.resize(WIDTH - PAD * 2, 80)
  const sub = await textNode(spec.page.hero.sub, 22, sans, inkHex); sub.resize(760, 40)
  const cta = figma.createFrame()
  cta.name = 'CTA'; cta.layoutMode = 'HORIZONTAL'; cta.primaryAxisSizingMode = 'AUTO'; cta.counterAxisSizingMode = 'AUTO'
  cta.paddingLeft = 28; cta.paddingRight = 28; cta.paddingTop = 14; cta.paddingBottom = 14; cta.cornerRadius = 8
  fill(cta, accentHex)
  cta.appendChild(await textNode(spec.page.hero.cta, 16, sans, '#ffffff'))
  hero.appendChild(eyebrow); hero.appendChild(headline); hero.appendChild(sub); hero.appendChild(cta)
  root.appendChild(hero)

  // --- Section bands ---
  for (const sec of spec.page.sections) {
    const band = figma.createFrame()
    band.name = `${sec.order}. ${sec.section}`; band.resize(WIDTH, 240)
    band.layoutMode = 'VERTICAL'; band.primaryAxisSizingMode = 'AUTO'; band.counterAxisSizingMode = 'FIXED'
    band.paddingLeft = PAD; band.paddingRight = PAD; band.paddingTop = 56; band.paddingBottom = 56; band.itemSpacing = 10
    fill(band, sec.order % 2 === 0 ? '#ffffff' : mistHex)
    band.appendChild(await textNode(`${sec.order}`, 13, mono, accentHex))
    band.appendChild(await textNode(sec.section, 34, serif, inkHex))
    const r = await textNode(sec.rationale, 16, sans, inkHex); r.resize(820, 24); band.appendChild(r)
    root.appendChild(band)
  }

  // --- Visual system strip (palette swatches + type sample) ---
  const vs = figma.createFrame()
  vs.name = 'Visual system'; vs.resize(WIDTH, 200)
  vs.layoutMode = 'VERTICAL'; vs.primaryAxisSizingMode = 'AUTO'; vs.counterAxisSizingMode = 'FIXED'
  vs.paddingLeft = PAD; vs.paddingRight = PAD; vs.paddingTop = 48; vs.paddingBottom = 48; vs.itemSpacing = 16
  fill(vs, '#ffffff')
  vs.appendChild(await textNode('VISUAL SYSTEM', 13, mono, accentHex))
  const swatches = figma.createFrame()
  swatches.name = 'Palette'; swatches.layoutMode = 'HORIZONTAL'; swatches.primaryAxisSizingMode = 'AUTO'
  swatches.counterAxisSizingMode = 'AUTO'; swatches.itemSpacing = 12
  fill(swatches, '#ffffff')
  for (const c of spec.page.palette) {
    const sw = figma.createFrame()
    sw.name = c.name; sw.layoutMode = 'VERTICAL'; sw.primaryAxisSizingMode = 'AUTO'; sw.counterAxisSizingMode = 'AUTO'; sw.itemSpacing = 6
    fill(sw, '#ffffff')
    const chip = figma.createRectangle(); chip.resize(120, 72); chip.cornerRadius = 8; fill(chip, c.hex)
    sw.appendChild(chip)
    sw.appendChild(await textNode(`${c.name}  ${c.hex}`, 12, mono, inkHex))
    swatches.appendChild(sw)
  }
  vs.appendChild(swatches)
  vs.appendChild(await textNode(`Type — primary: ${spec.page.typography.primary} · accent: ${spec.page.typography.accent}`, 14, sans, inkHex))
  root.appendChild(vs)

  // --- Conversion + open tensions ---
  const notes = figma.createFrame()
  notes.name = 'Conversion & tensions'; notes.resize(WIDTH, 200)
  notes.layoutMode = 'VERTICAL'; notes.primaryAxisSizingMode = 'AUTO'; notes.counterAxisSizingMode = 'FIXED'
  notes.paddingLeft = PAD; notes.paddingRight = PAD; notes.paddingTop = 48; notes.paddingBottom = 64; notes.itemSpacing = 8
  fill(notes, mistHex)
  notes.appendChild(await textNode('CONVERSION LOGIC', 13, mono, accentHex))
  notes.appendChild(await textNode(`Above fold: ${spec.page.conversion.aboveFoldPriority}`, 15, sans, inkHex))
  notes.appendChild(await textNode(`Trust: ${spec.page.conversion.trustSignals}`, 15, sans, inkHex))
  notes.appendChild(await textNode(`Mobile: ${spec.page.conversion.mobileDelta}`, 15, sans, inkHex))
  notes.appendChild(await textNode('OPEN TENSIONS', 13, mono, accentHex))
  for (const t of spec.page.openTensions) notes.appendChild(await textNode(`• ${t}`, 15, sans, inkHex))
  root.appendChild(notes)

  root.x = 0; root.y = 0
  return page.id
}

// Build the synthesis page from the diff.
export async function buildSynthesisPage(spec: SynthesisSpec): Promise<string> {
  const page = figma.createPage()
  page.name = '⚡ Synthesis'
  figma.currentPage = page

  const sans = await safeFont('Inter', 'Regular')
  const mono = await safeFont('Inter', 'Regular')

  const root = figma.createFrame()
  root.name = 'Synthesis'; root.resize(900, 100)
  root.layoutMode = 'VERTICAL'; root.primaryAxisSizingMode = 'AUTO'; root.counterAxisSizingMode = 'FIXED'
  root.paddingLeft = 64; root.paddingRight = 64; root.paddingTop = 64; root.paddingBottom = 64; root.itemSpacing = 14
  fill(root, '#ffffff')
  root.appendChild(await textNode(spec.projectName, 28, sans, '#1a1a18'))

  const colorFor = (t: string) => t === 'aligned' ? '#1D9E75' : t === 'tension' ? '#D85A30' : '#0C447C'
  for (const item of spec.items) {
    const block = figma.createFrame()
    block.layoutMode = 'VERTICAL'; block.primaryAxisSizingMode = 'AUTO'; block.counterAxisSizingMode = 'FIXED'; block.resize(772, 10)
    block.paddingLeft = 16; block.paddingRight = 16; block.paddingTop = 12; block.paddingBottom = 12; block.cornerRadius = 8; block.itemSpacing = 4
    fill(block, '#f7f6f3')
    block.appendChild(await textNode(item.type.toUpperCase(), 12, mono, colorFor(item.type)))
    const tx = await textNode(item.text + (item.respondents?.length ? `  (${item.respondents.join(', ')})` : ''), 15, sans, '#1a1a18')
    tx.resize(740, 20); block.appendChild(tx)
    root.appendChild(block)
  }
  root.x = 0; root.y = 0
  return page.id
}
```

- [ ] **Step 4: Run the hexToRgb test, expect PASS**

```bash
cd ~/Sites/ux-brief/figma-plugin && npx vitest run test/hex.test.ts
```
Expected: 3 passing. (The Figma-node functions are verified by loading in Figma, Task 5 — they need the `figma` runtime.)

- [ ] **Step 5: Commit**

```bash
cd ~/Sites/ux-brief && git add -A && git commit -m "plugin: node builder (build-page.ts) + hexToRgb test"
```

---

## Task 4: Sandbox entry + UI

**Files:**
- Create: `figma-plugin/code.ts`, `figma-plugin/ui.html`

- [ ] **Step 1: Create `figma-plugin/code.ts`**

```ts
import { buildStakeholderPage, buildSynthesisPage } from './lib/build-page'
import type { FigmaFeed } from './types'

figma.showUI(__html__, { width: 360, height: 320 })

figma.ui.onmessage = async (msg: { type: string; feed?: FigmaFeed }) => {
  if (msg.type === 'build' && msg.feed) {
    try {
      const feed = msg.feed
      if (!feed.layouts?.length) { figma.notify('No concepts in this session yet.'); return }
      for (const layout of feed.layouts) await buildStakeholderPage(layout)
      if (feed.synthesis) await buildSynthesisPage(feed.synthesis)
      figma.notify(`Built ${feed.layouts.length} page(s)${feed.synthesis ? ' + synthesis' : ''}.`)
    } catch (e) {
      figma.notify(`Build failed: ${(e as Error).message}`)
    }
  }
  if (msg.type === 'close') figma.closePlugin()
}
```

- [ ] **Step 2: Create `figma-plugin/ui.html`**

The iframe does the `fetch` (the sandbox cannot). It posts the feed to `code.ts`.
```html
<!DOCTYPE html>
<html>
<head><meta charset="utf-8" />
<style>
  body { font-family: Inter, system-ui, sans-serif; font-size: 13px; margin: 0; padding: 16px; color: #1a1a18; }
  label { display: block; font-size: 11px; text-transform: uppercase; letter-spacing: .06em; color: #8a8a84; margin: 10px 0 4px; }
  input { width: 100%; padding: 8px; border: 1px solid #ddd; border-radius: 6px; box-sizing: border-box; }
  button { margin-top: 16px; width: 100%; padding: 10px; border: none; border-radius: 8px; background: #1a1a18; color: #fff; font-size: 13px; cursor: pointer; }
  button:disabled { opacity: .4; cursor: not-allowed; }
  .status { margin-top: 12px; font-size: 12px; color: #4a4a46; min-height: 16px; }
</style></head>
<body>
  <label>App URL</label>
  <input id="appUrl" value="http://localhost:3000" />
  <label>Session ID</label>
  <input id="sessionId" placeholder="uuid from /admin or the magic link" />
  <label>Token</label>
  <input id="token" placeholder="token from the magic link" />
  <button id="go">Fetch & build</button>
  <div class="status" id="status"></div>
<script>
  const $ = (id) => document.getElementById(id)
  $('go').onclick = async () => {
    const appUrl = $('appUrl').value.replace(/\/+$/, '')
    const sessionId = $('sessionId').value.trim()
    const token = $('token').value.trim()
    if (!sessionId || !token) { $('status').textContent = 'Session ID and token are required.'; return }
    $('go').disabled = true; $('status').textContent = 'Fetching feed…'
    try {
      const res = await fetch(`${appUrl}/api/figma-feed?sessionId=${encodeURIComponent(sessionId)}&token=${encodeURIComponent(token)}`)
      const feed = await res.json()
      if (!res.ok) throw new Error(feed.error || ('HTTP ' + res.status))
      $('status').textContent = `Building ${feed.layouts.length} page(s)…`
      parent.postMessage({ pluginMessage: { type: 'build', feed } }, '*')
    } catch (e) {
      $('status').textContent = 'Error: ' + e.message
    } finally {
      $('go').disabled = false
    }
  }
</script>
</body>
</html>
```

- [ ] **Step 3: Build the plugin bundle**

```bash
cd ~/Sites/ux-brief/figma-plugin && npm run build
```
Expected: `code.js` is produced with no errors.

- [ ] **Step 4: Commit**

```bash
cd ~/Sites/ux-brief && git add -A && git commit -m "plugin: sandbox entry (code.ts) + UI (ui.html) + build"
```

---

## Task 5: Load + verify in Figma — offline fixture first, then live

**Files:** none (manual verification; temporary fixture wiring)

- [ ] **Step 1: Offline build check with the fixture**

Temporarily verify `build-page.ts` against `sample-feed.json` without the web app: in `ui.html`, add a second button `<button id="sample">Build sample</button>` and a handler that imports the fixture inline. Simplest: paste the sample JSON into the three flows is not possible, so instead test the live path in Step 3. For an offline smoke test, temporarily replace the `go` handler body with:
```js
// TEMP offline test: load fixture shipped with the plugin
const feed = await fetch('sample-feed.json').then(r => r.json())
parent.postMessage({ pluginMessage: { type: 'build', feed } }, '*')
```
Rebuild (`npm run build`).

- [ ] **Step 2: HUMAN STEP — import the plugin in Figma**

Tell the user, verbatim:
> In the Figma **desktop app**, open any file. Menu -> Plugins -> Development -> **Import plugin from manifest…** and select `~/Sites/ux-brief/figma-plugin/manifest.json`. Then run Plugins -> Development -> "UX Brief → Figma".

- [ ] **Step 3: Verify the offline render**

Run the plugin with the TEMP fixture handler. Expected: two new Figma pages (`Aadam · CTO`, `Sara · Brand Lead`) each with a 1440px homepage frame — hero band (mist bg, large serif headline, accent CTA), numbered section bands alternating background, a palette swatch strip with correct colors, and a conversion/tensions block — plus a `⚡ Synthesis` page with aligned (green) / tension (red) / priority (blue) blocks. Fix layout/font issues in `build-page.ts` and rebuild until it renders cleanly.

- [ ] **Step 4: Restore the live `go` handler**

Revert the TEMP change from Step 1 so the button fetches from the feed endpoint again. Rebuild.

- [ ] **Step 5: Verify the live path (PREREQ: Sub-project A running with a diffed session)**

Run the plugin, enter the App URL (`http://localhost:3000` or the deployed URL), a real `sessionId`, and a real `token` (from a magic link or `/admin`). Click "Fetch & build". Expected: the same pages render from live data. A bad token shows `Error: Invalid or expired token` in the status line and builds nothing.

- [ ] **Step 6: Commit**

```bash
cd ~/Sites/ux-brief && git add -A && git commit -m "plugin: verified render (offline fixture + live feed)"
```

---

## Task 6: Plugin README + (optional) write-back note

**Files:**
- Create: `figma-plugin/README.md`

- [ ] **Step 1: Write `figma-plugin/README.md`**

```markdown
# UX Brief → Figma plugin

Builds real homepage mockups in Figma from a UX Brief session.

## Install (development)
1. `cd figma-plugin && npm install && npm run build`
2. Figma desktop -> Plugins -> Development -> Import plugin from manifest -> select `manifest.json`.

## Use
1. Run the plugin in any Figma file.
2. Enter the App URL, Session ID, and Token (from a magic link or /admin).
3. "Fetch & build" -> one page per stakeholder + a ⚡ Synthesis page.

## Contract
Consumes `GET {APP_URL}/api/figma-feed?sessionId&token` -> `FigmaFeed`
(`types.ts` mirrors the web app's `types/index.ts`; keep them in sync).

## Limits (v1)
- Development-mode plugin (not published).
- Structured-layout fidelity, not an art-directed comp. Desktop only.
- networkAccess.allowedDomains is `["*"]` for dev — tighten to your deployed origin before sharing.

## Future (Tier 2, not built)
- Write `figma_node_id` + session status back to the app (POST /api/figma-mark-exported).
- Real component instances + Figma variables from the design tokens.
- Mobile (390px) frame alongside desktop.
```

- [ ] **Step 2: Commit**

```bash
cd ~/Sites/ux-brief && git add -A && git commit -m "plugin: README"
```

---

## Self-Review (completed during authoring)

- **Spec coverage:** Design §5.1 structure -> Task 1–4 files. §5.2 flow (UI fetch -> postMessage -> code.ts builds page-per-stakeholder + synthesis) -> `ui.html` (Task 4) + `code.ts` (Task 4) + `build-page.ts` (Task 3). §5.3 feed consumption -> the `fetch` URL matches Sub-project A Task 12 exactly (`/api/figma-feed?sessionId&token`). §5.4 fidelity (1440px desktop, real type/color/proportions, mobile as stretch — not built) -> `build-page.ts`. Offline-fixture-then-live testing (§8) -> Task 5.
- **Contract consistency:** `figma-plugin/types.ts` (Task 2) mirrors Sub-project A's `LayoutSpec`/`SynthesisSpec`/`FigmaFeed` (Plan A Task 1 Step 9) field-for-field; `sample-feed.json` (Task 2) validates against it; `build-page.ts` reads only fields present in both.
- **Function consistency:** `hexToRgb`, `buildStakeholderPage`, `buildSynthesisPage` defined in `build-page.ts` (Task 3) and imported in `code.ts` (Task 4) under the same names. esbuild bundles `code.ts` -> `code.js`, which `manifest.json` (`main`) points to.
- **Deferred (documented):** write-back of `figma_node_id`/status is explicitly Tier 2 (README) — best-effort, not built in v1, matching design §2 and §10.
```
