import { readFileSync } from 'node:fs'
import { dirname } from 'node:path'
import { compile } from 'tailwindcss'
import { describe, expect, it } from 'vitest'

// P1-S1: globals.css and tokens.ts are the docs/02 blocks verbatim, and Tailwind's defaults emit no CSS.
function docsBlock(headingStart: string, lang: string): string {
  const lines = readFileSync('docs/02-design-system.md', 'utf8').split('\n')
  const h = lines.findIndex((l) => l.startsWith(headingStart))
  const open = lines.findIndex((l, i) => i > h && l.startsWith('```' + lang))
  const close = lines.findIndex((l, i) => i > open && l.startsWith('```'))
  return lines.slice(open + 1, close).join('\n') + '\n'
}

const globals = readFileSync('src/app/globals.css', 'utf8')

async function build(candidates: string[]): Promise<string> {
  const compiler = await compile(globals, {
    base: process.cwd(),
    loadStylesheet: async (id) => {
      const path = id === 'tailwindcss' ? 'node_modules/tailwindcss/index.css' : id
      return { path, base: dirname(path), content: readFileSync(path, 'utf8') }
    },
  })
  return compiler.build(candidates)
}

describe('design tokens', () => {
  it('copies docs/02 §2.13 and §2.14 verbatim', () => {
    expect(globals).toBe(docsBlock('### §2.13 `src/app/globals.css`', 'css'))
    expect(readFileSync('src/config/tokens.ts', 'utf8')).toBe(docsBlock('### §2.14 `src/config/tokens.ts`', 'ts'))
  })

  it('emits the Qadam utilities', async () => {
    const css = await build(['text-body', 'rounded-card', 'bg-violet', 'shadow-sheet', 'md:flex', 'max-w-column'])
    for (const cls of ['.text-body', '.rounded-card', '.bg-violet', '.shadow-sheet', '.md\\:flex', '.max-w-column'])
      expect(css, cls).toContain(cls)
  })

  it('emits nothing for Tailwind defaults that are off-system', async () => {
    const css = await build(['text-sm', 'rounded-lg', 'bg-gray-100', 'sm:flex', 'shadow-md', '2xl:flex', 'rounded'])
    for (const cls of ['.text-sm', '.rounded-lg', '.bg-gray-100', '.sm\\:flex', '.shadow-md', '.\\32 xl\\:flex'])
      expect(css, cls).not.toContain(cls)
    expect(css).not.toMatch(/\.rounded\s*\{/)
  })
})
