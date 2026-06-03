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
