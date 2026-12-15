import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs'
import { dirname, join, relative, resolve } from 'node:path'
import { describe, expect, it } from 'vitest'

// P1 §8 / §9.1: secrets and server modules stay on the server; UI strings live in messages.
const walk = (dir: string): string[] =>
  readdirSync(dir).flatMap((name) => {
    const path = join(dir, name)
    return statSync(path).isDirectory() ? walk(path) : [path]
  })
const files = walk('src').filter((f) => /\.(ts|tsx|mts)$/.test(f))
const source = new Map(files.map((f) => [f, readFileSync(f, 'utf8')]))
const rel = (f: string) => relative(process.cwd(), f).split('\\').join('/')

const stripComments = (code: string) => code.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:'"`])\/\/.*$/gm, '$1')

function resolveImport(from: string, spec: string): string | null {
  const base = spec.startsWith('@/')
    ? resolve('src', spec.slice(2))
    : spec.startsWith('.')
      ? resolve(dirname(from), spec)
      : null
  if (!base) return null
  for (const candidate of [base, `${base}.ts`, `${base}.tsx`, join(base, 'index.ts'), join(base, 'index.tsx')]) {
    if (existsSync(candidate) && statSync(candidate).isFile()) return rel(candidate)
  }
  return null
}
const importsOf = (code: string) =>
  [...code.matchAll(/(?:import|export)[^'"]*?from\s+['"]([^'"]+)['"]|import\s+['"]([^'"]+)['"]/g)].map(
    (m) => m[1] ?? m[2]!,
  )

describe('code boundaries', () => {
  it('reads SUPABASE_SECRET_KEY only in the allowed server files', () => {
    const allowed = new Set(['src/lib/supabase/admin.ts', 'src/features/analytics/track.ts'])
    const offenders = files.filter((f) => source.get(f)!.includes('SUPABASE_SECRET_KEY') && !allowed.has(rel(f)))
    expect(offenders).toEqual([])
  })

  it('never imports admin.ts or a server-only module into a client file', () => {
    const serverOnly = new Set(files.filter((f) => /^\s*import ['"]server-only['"]/m.test(source.get(f)!)).map(rel))
    expect(serverOnly.has('src/lib/supabase/admin.ts')).toBe(true)
    const offenders: string[] = []
    for (const f of files) {
      const code = source.get(f)!
      if (!/^\s*['"]use client['"]/.test(code)) continue
      for (const spec of importsOf(code)) {
        if (spec === 'server-only') offenders.push(`${rel(f)} → server-only`)
        const target = resolveImport(f, spec)
        if (target && serverOnly.has(target)) offenders.push(`${rel(f)} → ${target}`)
      }
    }
    expect(offenders).toEqual([])
  })

  it('never lets a client file reach a module that imports a Node builtin', () => {
    // A client bundle would get a browser polyfill (crypto-browserify is ~364 KB). Server Actions ('use server')
    // stay on the server, so the walk stops there.
    const offenders: string[] = []
    for (const f of files) {
      if (!/^\s*['"]use client['"]/.test(source.get(f)!)) continue
      const seen = new Set<string>()
      const queue = [f]
      while (queue.length) {
        const current = queue.shift()!
        const code = source.get(current) ?? ''
        for (const spec of importsOf(code)) {
          if (/^node:/.test(spec)) offenders.push(`${rel(f)} → ${rel(current)} imports ${spec}`)
          const target = resolveImport(current, spec)
          if (!target || seen.has(target)) continue
          seen.add(target)
          if (!/^\s*['"]use server['"]/.test(source.get(target) ?? readFileSync(target, 'utf8'))) queue.push(target)
        }
      }
    }
    expect(offenders).toEqual([])
  })

  it('keeps Cyrillic out of .tsx files except the allowlist', () => {
    const allow = [
      /^src\/app\/dev\//,
      /^src\/app\/global-error\.tsx$/,
      /^src\/i18n\/locales\.ts$/,
      /^src\/config\/brand\.ts$/,
    ]
    const offenders = files
      .filter((f) => f.endsWith('.tsx') && !allow.some((re) => re.test(rel(f))))
      .filter((f) => /[\u0400-\u04FF]/.test(stripComments(source.get(f)!)))
      .map(rel)
    expect(offenders).toEqual([])
  })

  it('formats dates on the server only (no toLocaleDateString)', () => {
    expect(files.filter((f) => source.get(f)!.includes('toLocaleDateString')).map(rel)).toEqual([])
  })
})
