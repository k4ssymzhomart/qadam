import { afterEach, describe, expect, it, vi } from 'vitest'

// Acceptance checks the review found untested: setLocale (P1-S6), /dev 404 in production (P1-S3), <title> (P1-S1).
const cookieSet = vi.fn()
const refresh = vi.fn()
vi.mock('next/headers', () => ({ cookies: async () => ({ set: cookieSet, get: () => undefined }) }))
vi.mock('next/cache', () => ({ refresh: () => refresh() }))
vi.mock('@/lib/supabase/server', () => ({
  createClient: async () => ({ auth: { getClaims: async () => ({ data: null }) } }),
}))
vi.mock('next/navigation', () => ({
  notFound: () => {
    throw new Error('NEXT_NOT_FOUND')
  },
}))
vi.mock('next-intl/server', () => ({
  getTranslations: async () => (key: string) => (key === 'lead' ? 'lead text' : key),
  getLocale: async () => 'ru',
  getMessages: async () => ({}),
}))
vi.mock('@/app/fonts', () => ({ inter: { variable: 'font-inter' } }))

afterEach(() => {
  vi.unstubAllEnvs()
  cookieSet.mockClear()
  refresh.mockClear()
})

describe('setLocale', () => {
  it('rejects anything but ru, kk and en', async () => {
    const { setLocale } = await import('@/features/profile/actions')
    expect(await setLocale('kz')).toEqual({ ok: false, error: { key: 'errors.invalid_input' } })
    expect(cookieSet).not.toHaveBeenCalled()
  })

  it('sets NEXT_LOCALE for a year, path /, SameSite=Lax, readable by the offline page, then refreshes', async () => {
    const { setLocale } = await import('@/features/profile/actions')
    expect(await setLocale('kk')).toEqual({ ok: true, data: undefined })
    expect(cookieSet).toHaveBeenCalledWith('NEXT_LOCALE', 'kk', {
      path: '/',
      maxAge: 31_536_000,
      sameSite: 'lax',
      httpOnly: false,
    })
    expect(refresh).toHaveBeenCalledOnce()
  })
})

describe('/dev in production', () => {
  it('answers 404', async () => {
    vi.stubEnv('VERCEL_ENV', 'production')
    const { default: DevLayout } = await import('@/app/dev/layout')
    await expect(DevLayout({ children: null } as never)).rejects.toThrow('NEXT_NOT_FOUND')
  })
})

describe('root metadata', () => {
  it('titles every page with brand.name and describes it with portal.lead', async () => {
    const { generateMetadata } = await import('@/app/layout')
    const { brand } = await import('@/config/brand')
    const meta = await generateMetadata()
    expect(meta.title).toBe(brand.name)
    expect(meta.applicationName).toBe(brand.name)
    expect(meta.description).toBe('lead text')
    expect(meta.robots).toMatchObject({ index: false, follow: false })
  })
})
