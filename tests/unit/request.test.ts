import { describe, expect, it, vi } from 'vitest'

vi.mock('next/headers', () => ({
  cookies: async () => ({ get: (name: string) => (name === 'NEXT_LOCALE' ? { name, value: 'ru' } : undefined) }),
  headers: async () => ({ get: () => null }),
}))
vi.mock('next-intl/server', () => ({ getRequestConfig: (fn: unknown) => fn }))

type Config = (params: { locale?: string; requestLocale: Promise<string | undefined> }) => Promise<{
  locale: string
  timeZone: string
  messages: { common: { retry: string } }
}>

const load = async () => (await import('@/i18n/request')).default as unknown as Config

describe('src/i18n/request.ts (P1 §0.5 item 9)', () => {
  it('honours an explicit locale before the cookie', async () => {
    const config = await (await load())({ locale: 'kk', requestLocale: Promise.resolve(undefined) })
    expect(config.locale).toBe('kk')
    expect(config.messages.common.retry).toBe('Қайталау')
    expect(config.timeZone).toBe('Asia/Almaty')
  })

  it('uses the cookie without an explicit locale or with an invalid one', async () => {
    const getConfig = await load()
    expect((await getConfig({ requestLocale: Promise.resolve(undefined) })).locale).toBe('ru')
    expect((await getConfig({ locale: 'de', requestLocale: Promise.resolve(undefined) })).locale).toBe('ru')
  })
})
