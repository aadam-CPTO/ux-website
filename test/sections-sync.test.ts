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
        const v = (sample as unknown as Record<string, unknown>)[f.id]
        if (f.type === 'chips') expect(Array.isArray(v), `${f.id} should be string[]`).toBe(true)
        else expect(typeof v === 'string', `${f.id} should be string`).toBe(true)
      }
    }
  })
})
