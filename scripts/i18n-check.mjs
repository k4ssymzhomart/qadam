#!/usr/bin/env node
// pnpm i18n:check (P1 §5.7, docs/03 §10.7): prints every problem and exits 1 on any failure.
// (1) ru, kk and en have identical key sets · (2) every DB error key has errors.<key> in ru.json ·
// (3) no unused keys · (4) warns (no failure) for KK keys missing from messages/kk.review.md.
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs'
import { extname, join } from 'node:path'

const readJson = (path) => JSON.parse(readFileSync(path, 'utf8'))
const flatten = (tree, prefix = '') =>
  Object.entries(tree).flatMap(([key, value]) =>
    value && typeof value === 'object' ? flatten(value, `${prefix}${key}.`) : [`${prefix}${key}`],
  )
const walk = (dir) =>
  readdirSync(dir).flatMap((name) => {
    const path = join(dir, name)
    return statSync(path).isDirectory() ? walk(path) : [path]
  })

const problems = []
const warnings = []
const keys = Object.fromEntries(['ru', 'kk', 'en'].map((l) => [l, new Set(flatten(readJson(`messages/${l}.json`)))]))

// (1) identical key sets
for (const locale of ['kk', 'en']) {
  for (const key of keys.ru) if (!keys[locale].has(key)) problems.push(`${locale}.json lacks ${key}`)
  for (const key of keys[locale]) if (!keys.ru.has(key)) problems.push(`${locale}.json has ${key}, which ru.json lacks`)
}

// (2) every DB error key has copy
const errorSource = readFileSync('src/lib/error-keys.ts', 'utf8')
const setBody = errorSource.slice(errorSource.indexOf('new Set'))
const errorKeys = [...setBody.matchAll(/'([a-z0-9_]+)'/g)].map((m) => m[1])
if (errorKeys.length === 0) problems.push('no keys found in src/lib/error-keys.ts')
for (const key of errorKeys) if (!keys.ru.has(`errors.${key}`)) problems.push(`ru.json lacks errors.${key}`)

// (3) unused keys
const sources = walk('src')
  .filter((path) => ['.ts', '.tsx', '.js', '.jsx', '.mjs'].includes(extname(path)))
  .map((path) => readFileSync(path, 'utf8'))
const quoted = (value, text) =>
  text.includes(`'${value}'`) || text.includes(`"${value}"`) || text.includes(`\`${value}\``)
const { prefixes } = readJson('scripts/i18n-dynamic.json')
for (const key of keys.ru) {
  if (prefixes.some((prefix) => key.startsWith(prefix))) continue
  if (sources.some((text) => quoted(key, text))) continue
  const parts = key.split('.')
  let used = false
  for (let i = 1; i < parts.length && !used; i++) {
    const namespace = parts.slice(0, i).join('.')
    const rest = parts.slice(i).join('.')
    used = sources.some((text) => quoted(namespace, text) && quoted(rest, text))
  }
  if (!used) problems.push(`unused key: ${key}`)
}

// (4) KK review list (warning only)
const review = existsSync('messages/kk.review.md') ? readFileSync('messages/kk.review.md', 'utf8') : ''
for (const key of keys.kk) if (!review.includes(`\`${key}\``)) warnings.push(`kk.review.md lacks ${key}`)

for (const w of warnings) console.warn(`warning: ${w}`)
for (const p of problems) console.error(`error: ${p}`)
if (problems.length) {
  console.error(`i18n-check: ${problems.length} problem(s)`)
  process.exit(1)
}
console.log(`i18n-check: ok (${keys.ru.size} keys${warnings.length ? `, ${warnings.length} warning(s)` : ''})`)
