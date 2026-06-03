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

// Build one stakeholder homepage frame on a dedicated page. Returns the page id.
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

  // Hero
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

  // Section bands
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

  // Visual system strip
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

  // Conversion + open tensions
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
