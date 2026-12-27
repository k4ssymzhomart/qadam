import { beforeEach, describe, expect, it, vi } from 'vitest'

// The writer of events (docs/01 §12.1): the kind of device and the language stand on every event, also when the caller has not
// passed them.
const insert = vi.fn(async () => ({ error: null }))
let later: (() => Promise<void>)[] = []
let agent: () => string | null
let accepts: string | null
let cookie: string | undefined

vi.mock('next/server', () => ({ after: (work: () => Promise<void>) => void later.push(work) }))
vi.mock('next/headers', () => ({
  headers: async () => ({ get: (name: string) => ({ 'user-agent': agent(), 'accept-language': accepts })[name] }),
  cookies: async () => {
    const value = cookie // a request keeps the cookies it came with
    return { get: (name: string) => (name === 'NEXT_LOCALE' && value ? { value } : undefined) }
  },
}))
vi.mock('@/lib/supabase/admin', () => ({ createAdminClient: () => ({ from: () => ({ insert }) }) }))

const { track } = await import('@/features/analytics/track')

const IPHONE = 'Mozilla/5.0 (iPhone; CPU iPhone OS 19_0 like Mac OS X) AppleWebKit/605.1.15 Mobile/15E148 Safari/604.1'
const stored = async () => {
  for (const work of later) await work()
  return insert.mock.calls.map(([row]: unknown[]) => row as { props: Record<string, unknown> })
}

describe('track', () => {
  beforeEach(() => {
    later = []
    insert.mockClear()
    agent = () => IPHONE
    accepts = 'en-US,en;q=0.9'
    cookie = undefined
    vi.stubEnv('ANALYTICS_SECRET', 'secret')
    vi.stubEnv('SUPABASE_SECRET_KEY', 'key')
    vi.stubEnv('NEXT_PUBLIC_SUPABASE_URL', 'http://127.0.0.1:54321')
  })

  it('reads the device from the request when the caller has not passed it', async () => {
    await track('certificate_issued', { kind: 'award' }, { role: 'teacher', locale: 'kk' })
    const [row] = await stored()
    expect(row!.props).toEqual({ kind: 'award', locale: 'kk', platform: 'ios' })
  })

  it('reads the language in which the app speaks, too: what was chosen, then what the browser asks for', async () => {
    await track('school_verified', { method: 'staff' }, { role: 'student', grade: 9 })
    cookie = 'kk'
    await track('school_verified', { method: 'staff' }, { role: 'student', grade: 9 })
    const props = { method: 'staff', platform: 'ios', grade_band: '9-11' }
    expect((await stored()).map((row) => row.props)).toEqual([
      { ...props, locale: 'en' },
      { ...props, locale: 'kk' },
    ])
  })

  it('takes the device and the language of the caller first', async () => {
    cookie = 'kk'
    await track('certificate_issued', { kind: 'award' }, { userAgent: 'Mozilla/5.0 (Linux; Android 15)', locale: 'ru' })
    await track('certificate_issued', { kind: 'award' }, { userAgent: null, locale: null })
    expect((await stored()).map(({ props }) => [props.platform, props.locale])).toEqual([
      ['android', 'ru'],
      ['other', undefined],
    ])
  })

  it('stores the event without a request, too', async () => {
    agent = () => {
      throw new Error('outside a request scope')
    }
    await track('certificate_issued', { kind: 'award' })
    expect((await stored()).map(({ props }) => props)).toEqual([{ kind: 'award', platform: 'other' }])
  })

  it('never stores the name of the browser itself', async () => {
    await track('certificate_issued', { kind: 'award' })
    expect(JSON.stringify(await stored())).not.toMatch(/Mozilla|iPhone|en-US/)
  })

  it('drops what is not on the list, and stores nothing without the keys', async () => {
    await track('page_viewed', {})
    vi.stubEnv('SUPABASE_SECRET_KEY', '')
    await track('certificate_issued', { kind: 'award' })
    expect(later).toEqual([])
  })
})
