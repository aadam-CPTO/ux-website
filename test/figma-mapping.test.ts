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
