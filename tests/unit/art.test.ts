import { existsSync, readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { artSrc, assertArtOnViolet, onViolet, usesOffFilter, type ArtName } from '@/config/art'

// The registry keeps its name lists private (docs/02 §4.2 verbatim), so the test reads them from the source.
const source = readFileSync('src/config/art.ts', 'utf8')
const names = [...source.matchAll(/const (SAFE|MODERATE|UNSAFE) = \[([^\]]*)\]/g)].flatMap((m) =>
  [...m[2]!.matchAll(/'([^']+)'/g)].map((x) => x[1] as ArtName),
)

describe('3D art registry (docs/02 §4)', () => {
  it('has 70 names and 4 -off files, each converted to public/art', () => {
    expect(names).toHaveLength(70)
    expect(new Set(names).size).toBe(70)
    for (const name of names) expect(existsSync(`public${artSrc(name)}`), name).toBe(true)
    for (const tab of ['tab-home', 'tab-practice', 'tab-profile', 'tab-progress'] as const)
      expect(existsSync(`public${artSrc(tab, true)}`), tab).toBe(true)
  })

  it('classifies on-violet safety', () => {
    expect(onViolet('stairs')).toBe('moderate')
    expect(onViolet('cloud')).toBe('safe')
    expect(onViolet('badge')).toBe('unsafe')
  })

  it('guards violet containers in development', () => {
    expect(() => assertArtOnViolet('badge', 28)).toThrow(/not allowed on violet/)
    expect(() => assertArtOnViolet('bell', 40)).toThrow(/moderate/)
    expect(() => assertArtOnViolet('bell', 64)).not.toThrow()
    expect(() => assertArtOnViolet('sneaker', 28)).not.toThrow()
  })

  it('picks the -off file or the art-off filter', () => {
    expect(artSrc('tab-home', true)).toBe('/art/tab-home-off.webp')
    expect(artSrc('sneaker', true)).toBe('/art/sneaker.webp')
    expect(usesOffFilter('sneaker', true)).toBe(true)
    expect(usesOffFilter('tab-home', true)).toBe(false)
  })

  it('takes the small file where there is one, up to 40 px', () => {
    for (const name of ['key', 'nametag'] as const) {
      expect(artSrc(name, false, 40)).toBe(`/art/${name}-120.webp`)
      expect(existsSync(`public${artSrc(name, false, 40)}`), name).toBe(true)
      expect(artSrc(name, false, 64)).toBe(`/art/${name}.webp`)
    }
    expect(artSrc('gift', false, 40)).toBe('/art/gift.webp')
    expect(artSrc('tab-home', true, 24)).toBe('/art/tab-home-off.webp')
  })
})
