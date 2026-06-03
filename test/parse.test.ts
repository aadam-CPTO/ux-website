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
