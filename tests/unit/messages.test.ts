import { createTranslator } from 'next-intl'
import { describe, expect, it } from 'vitest'
import en from '../../messages/en.json'
import kk from '../../messages/kk.json'
import ru from '../../messages/ru.json'
import { deepMerge, flattenKeys, type MessageTree } from '@/i18n/merge'
import { pseudo } from '@/i18n/pseudo'

const all = { ru, kk, en } as Record<string, MessageTree>
const leafValues = (tree: MessageTree): string[] =>
  Object.values(tree).flatMap((v) => (typeof v === 'string' ? [v] : leafValues(v)))

describe('message files', () => {
  it('have identical key sets', () => {
    const ruKeys = flattenKeys(ru).sort()
    expect(flattenKeys(kk).sort()).toEqual(ruKeys)
    expect(flattenKeys(en).sort()).toEqual(ruKeys)
  })

  it('fill a missing KK key with the RU string', () => {
    const kkWithout = structuredClone(kk) as MessageTree
    delete (kkWithout.common as MessageTree).retry
    const merged = deepMerge(ru, kkWithout) as { common: { retry: string; home: string } }
    expect(merged.common.retry).toBe('Повторить')
    expect(merged.common.home).toBe('Басты бетке')
  })

  // «қадам» is also the everyday Kazakh word for "step" (the tagline, ui.step): only the name counts, i.e. Latin
  // «Qadam» in any case or the capitalised whole word «Қадам».
  it('never name the product literally (brand.name arrives through {brand})', () => {
    for (const [locale, tree] of Object.entries(all)) {
      const offenders = leafValues(tree).filter((v) => /qadam/i.test(v) || /(^|[^\p{L}])Қадам(?![\p{L}])/u.test(v))
      expect(offenders, locale).toEqual([])
    }
  })

  it('stay valid ICU under the pseudo-locale', () => {
    const messages = pseudo(deepMerge(ru, kk)) as typeof ru
    const tPwa = createTranslator({ locale: 'kk', messages, namespace: 'pwa' })
    const tUi = createTranslator({ locale: 'kk', messages, namespace: 'ui' })
    expect(tPwa('promptTitle', { brand: 'Qadam' })).toMatch(/^Qadam .+Ә+$/)
    expect(tUi('step', { n: 2, total: 6 })).toMatch(/6.+2.+Ә+$/)
  })
})
