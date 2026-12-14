import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'

// S1 · docs/03 §2: exact pins, no ranges, the documented framework versions.
const pkg = JSON.parse(readFileSync('package.json', 'utf8')) as {
  dependencies: Record<string, string>
  devDependencies: Record<string, string>
  engines: Record<string, string>
}

describe('package.json pins', () => {
  it('pins every dependency to an exact version', () => {
    const all = { ...pkg.dependencies, ...pkg.devDependencies }
    const ranged = Object.entries(all).filter(([, v]) => !/^\d+\.\d+\.\d+$/.test(v))
    expect(ranged).toEqual([])
  })

  it('uses the documented framework versions', () => {
    expect(pkg.dependencies.next).toBe('16.5.1')
    expect(pkg.dependencies.react).toBe('19.3.1')
    expect(pkg.devDependencies.tailwindcss).toBe('4.3.5')
    expect(pkg.devDependencies.typescript).toBe('5.9.3')
    expect(pkg.devDependencies.supabase).toBe('3.6.0')
    expect(pkg.engines.node).toBe('24.x')
  })
})
