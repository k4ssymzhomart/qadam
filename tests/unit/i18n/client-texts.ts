import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import ru from '../../../messages/ru.json'

/** Which texts the browser needs for a page, read from the code: the page's imports, from each "use client" on. */

const SRC = resolve('src')
const IMPORT =
  /(?:^|\n)\s*(?:import|export)\s+(?!type\b)(?:[^'";]*?\sfrom\s+)?['"]([^'"]+)['"]|\bimport\(\s*['"]([^'"]+)['"]\s*\)/g
/** useTranslations('teacher.review') in a component … */
const CALL = /useTranslations\(\s*['"`]([\w.]+)['"`]\s*\)/g
/** … or getTranslations('legal.policy') in one of the server, whose texts never travel */
const SERVER_CALL = /getTranslations\(\s*(?:\{[^}]*\}|['"`][^'"`]*['"`])\s*\)/g
/** … and whole keys, which an action answers and the component looks up: { key: 'teacher.review.signedOut' } */
const KEY = /['"`]([a-z]\w*(?:\.\w+)+)['"`]/g
/** … and keys with a part that is only known at run time: `projects.status.${status}` */
const BEGINNING = /`([a-z]\w*(?:\.\w+)*)\.\$\{/g

/** Is it a text or a group of texts in messages/ru.json? */
export function exists(key: string) {
  let at: unknown = ru
  for (const part of key.split('.')) {
    if (typeof at !== 'object' || at === null || !(part in at)) return false
    at = (at as Record<string, unknown>)[part]
  }
  return true
}

type Source = {
  client: boolean
  /** "use server" */
  action: boolean
  /** `server-only` */
  server: boolean
  imports: string[]
  /** What a component reads: useTranslations('teacher.review') */
  own: string[]
  /** Keys that stand anywhere else, such as in the answer of an action */
  keys: string[]
}
/** Where a module runs. `action`: behind a Server Action, on the server, but what it answers is read in the browser */
type Place = 'server' | 'browser' | 'action'
const sources = new Map<string, Source>()

function file(from: string, name: string) {
  const base = name.startsWith('@/')
    ? join(SRC, name.slice(2))
    : name.startsWith('.')
      ? resolve(dirname(from), name)
      : null
  if (!base) return null
  const found = [base, `${base}.ts`, `${base}.tsx`, join(base, 'index.ts'), join(base, 'index.tsx')].find(
    (path) => /\.tsx?$/.test(path) && existsSync(path),
  )
  return found ?? null
}

function read(path: string): Source {
  const known = sources.get(path)
  if (known) return known
  const code = readFileSync(path, 'utf8')
  // Without comments and without the lines for the server's log: `certificates.${scope}` is no text there
  const plain = code.replace(/\/\*[\s\S]*?\*\/|(?<![:'"])\/\/.*$/gm, '').replace(/console\.\w+\([^)]*\)/g, '')
  const imports = [...plain.matchAll(IMPORT)].flatMap((m) => file(path, (m[1] ?? m[2])!) ?? [])
  const texts = (from: string, ...patterns: RegExp[]) =>
    patterns.flatMap((pattern) => [...from.matchAll(pattern)].map((m) => m[1]!)).filter(exists)
  const first = code.replace(/^(\s*\/\/.*\n|\s*\/\*[\s\S]*?\*\/)*/, '')
  const source: Source = {
    client: /^\s*['"]use client['"]/.test(first),
    action: /^\s*['"]use server['"]/.test(first),
    server: /(?:^|\n)import 'server-only'/.test(code),
    imports,
    own: texts(plain, CALL),
    keys: texts(plain.replace(CALL, '').replace(SERVER_CALL, ''), KEY, BEGINNING),
  }
  sources.set(path, source)
  return source
}

/** Every text that a module of the browser names, by the files that name it. */
export function clientTexts(entry: string) {
  const seen = new Set<string>()
  const found = new Map<string, Set<string>>()
  const visit = (path: string, from: Place) => {
    const mark = `${from}${path}`
    if (seen.has(mark)) return
    seen.add(mark)
    const source = read(path)
    // Behind a Server Action: such a module never gets into the browser, the build refuses it
    if (from !== 'server' && source.server) return
    const place = source.client ? 'browser' : from === 'browser' && source.action ? 'action' : from
    // A component that an action draws reads its texts on the server
    const texts = { server: [], action: source.keys, browser: [...source.own, ...source.keys] }[place]
    for (const key of texts) {
      if (!found.has(key)) found.set(key, new Set())
      found.get(key)!.add(path.slice(SRC.length + 1))
    }
    for (const next of source.imports) visit(next, place)
  }
  visit(resolve(entry), 'server')
  return found
}

/** The files Next.js starts a route from, below a folder of src/app. */
export function routeFiles(folder: string): string[] {
  return readdirSync(folder).flatMap((name) => {
    const path = join(folder, name)
    if (statSync(path).isDirectory()) return routeFiles(path)
    return /^(page|layout|loading|error|not-found|template|default)\.tsx$/.test(name) ? [path] : []
  })
}
