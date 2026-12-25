import { describe, expect, it } from 'vitest'
import { fromAcceptLanguage, isLocale, localeLabels, resolveLocale } from '@/i18n/locales'

describe('locale resolution (docs/03 §10.1)', () => {
  it('maps Accept-Language to a supported locale', () => {
    expect(fromAcceptLanguage('kk-KZ,ru;q=0.9')).toBe('kk')
    expect(fromAcceptLanguage('ru-KZ,ru;q=0.9')).toBe('ru')
    expect(fromAcceptLanguage('kz')).toBe('kk')
    expect(fromAcceptLanguage('en-US,en;q=0.8')).toBe('en')
    expect(fromAcceptLanguage('de')).toBeUndefined()
    expect(fromAcceptLanguage(null)).toBeUndefined()
  })

  it('falls back to ru and lets a valid cookie beat the header', () => {
    expect(resolveLocale(undefined, 'de')).toBe('ru')
    expect(resolveLocale(undefined, null)).toBe('ru')
    expect(resolveLocale('en', 'kk-KZ')).toBe('en')
    expect(resolveLocale('kz', 'en-US')).toBe('en') // an invalid cookie is ignored
  })

  it('knows exactly ru, kk and en, named in their own language', () => {
    expect(isLocale('kk')).toBe(true)
    expect(isLocale('kz')).toBe(false)
    expect(localeLabels.kk).toEqual({ name: 'Қазақша', short: 'Қаз' })
  })
})
