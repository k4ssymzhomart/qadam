import { existsSync, readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { describe, expect, it } from 'vitest'
import * as lists from '@/i18n/client-namespaces'
import { clientTexts, exists, routeFiles } from './client-texts'

/** The texts that a route file gives to the browser: <MoreTexts names={a list of client-namespaces.ts}>. */
const given = (path: string) =>
  [...readFileSync(path, 'utf8').matchAll(/<MoreTexts\s+names=\{(\w+)\}/g)].flatMap(
    ([, list]) => lists[list as keyof typeof lists] ?? [`no list ${list}`],
  )

/** What stands around a route file: the root's texts, those of the layouts above it and, for a page or a layout, its own. */
function around(path: string) {
  const names: string[] = [...lists.sharedTexts]
  for (let folder = dirname(path); folder.startsWith('src/app'); folder = dirname(folder)) {
    const layout = join(folder, 'layout.tsx')
    if (existsSync(layout)) names.push(...given(layout))
  }
  return /\/page\.tsx$/.test(path) ? [...names, ...given(path)] : names
}

const covers = (names: readonly string[], text: string) =>
  names.some((name) => text === name || text.startsWith(`${name}.`))
const files = routeFiles('src/app')

describe('texts of client components', () => {
  it.each(files)('%s has the texts its client components ask for', (path) => {
    const names = around(path)
    const missing = [...clientTexts(path)]
      .filter(([text]) => !covers(names, text))
      .map(([text, by]) => `${text} (${[...by][0]})`)
    expect(missing).toEqual([])
  })

  it('names only what exists', () => {
    for (const [list, names] of Object.entries(lists))
      expect(
        names.filter((name) => !exists(name)),
        list,
      ).toEqual([])
  })

  it('sends no text group that nothing below uses', () => {
    const used = new Map<string, Set<string>>()
    for (const path of files) {
      const texts = [...clientTexts(path).keys()]
      for (const name of around(path)) {
        if (!used.has(name)) used.set(name, new Set())
        for (const text of texts) if (covers([name], text) || name.startsWith(`${text}.`)) used.get(name)!.add(path)
      }
    }
    expect([...used].filter(([, by]) => by.size === 0).map(([name]) => name)).toEqual([])
  })
})
