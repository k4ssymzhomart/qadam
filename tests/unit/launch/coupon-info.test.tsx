import { act, fireEvent, screen } from '@testing-library/react'
import { createTranslator } from 'next-intl'
import type { ReactElement, ReactNode } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { RedeemAnswer, RedeemOptions } from '@/features/launch/redeem'
import type { RedeemRow } from '@/features/launch/scan-contract'
import { setScanPrefs } from '@/features/launch/scan-prefs'
import type { ScanCampaign } from '@/features/launch/types'
import ru from '../../../messages/ru.json'
import { callOf, mockDb, refused, type Answer } from '../export/mock-db'
import { student } from '../export/people'
import { textOf } from '../p3/text-of'
import { renderWithIntl } from '../render'

// /coupon/<token> (P6-S11, docs/04 §4.6): what the camera of any phone opens. What the database tells whom is in pgTAP 041.
const TOKEN = 'AbCdEfGhIjKlMnOpQrSt_-'
const fake = vi.hoisted(() => ({
  db: {} as { client: object },
  campaigns: vi.fn(),
  redeem: vi.fn<(client: unknown, value: string, options: RedeemOptions) => Promise<RedeemAnswer>>(),
  latency: vi.fn(async () => ({ error: null })),
  scan: vi.fn(async () => ({ ok: true })),
  replace: vi.fn(),
  wake: vi.fn(),
  sound: vi.fn(async () => {}),
}))
vi.mock('react', async (original) => ({ ...(await original<typeof import('react')>()), cache: (fn: unknown) => fn }))
vi.mock('next-intl/server', () => ({
  getTranslations: async (namespace: never) => createTranslator({ locale: 'ru', messages: ru, namespace }),
  getLocale: async () => 'ru',
}))
vi.mock('next/navigation', async (original) => ({
  ...(await original<object>()),
  redirect: (to: string) => {
    throw new Error(`REDIRECT ${to}`)
  },
  useRouter: () => ({ replace: fake.replace }),
}))
vi.mock('@/i18n/more-texts', () => ({ MoreTexts: ({ children }: { children: ReactNode }) => children }))
vi.mock('@/components/shell/public-shell', () => ({
  PublicShell: ({ cta, children }: { cta?: string; children: ReactNode }) => <main data-cta={cta}>{children}</main>,
}))
vi.mock('@/lib/supabase/server', () => ({ createClient: async () => fake.db.client, createLetterClient: vi.fn() }))
vi.mock('@/lib/supabase/client', () => ({ createClient: () => ({ rpc: fake.latency }) }))
vi.mock('@/lib/auth/viewer', () => ({ requireViewer: async () => student }))
vi.mock('@/features/launch/redeem', () => ({ redeemWithRetry: fake.redeem }))
vi.mock('@/features/launch/telemetry', () => ({ trackCouponScan: fake.scan }))
vi.mock('@/components/qr/scan-sound', () => ({ wakeScanSound: fake.wake, playScanSound: fake.sound }))
vi.mock('@/features/launch/queries', async (original) => ({
  ...(await original<object>()),
  getScanCampaigns: fake.campaigns,
}))
const { getCouponInfo } = await import('@/features/launch/queries')
const { default: CouponInfoPage, generateMetadata } = await import('@/app/(public)/coupon/[token]/page')

const info = (over: object = {}) => ({
  campaign_title: 'Запуск',
  prize_label: { ru: 'Выпечка + сок', kk: 'Тоқаш + шырын' },
  status: null,
  redeemed_at: null,
  is_mine: false,
  can_redeem: false,
  ...over,
})
const auth = { getClaims: async () => ({ data: { claims: { sub: student.id } } }) }
const OWN: Answer = {
  data: [
    { token: 'another-one-of-the-same', campaigns: { slug: 'spring' } },
    { token: TOKEN, campaigns: { slug: 'binom' } },
  ],
}
const given = (coupon: object | null) => {
  const db = mockDb(({ from }) => (from === 'rpc:coupon_public_info' ? { data: coupon ? [coupon] : [] } : OWN))
  fake.db = { ...db, client: { ...db.client, auth } }
  return db
}
const campaign: ScanCampaign = {
  id: 'campaign-1',
  slug: 'binom',
  title: 'Запуск',
  prize: 'Выпечка + сок',
  isTest: false,
  startsAt: '2026-12-28T06:00:00Z',
  endsAt: '2026-12-28T10:30:00Z',
}
const open = async (token = TOKEN) => {
  const page = await CouponInfoPage({ params: Promise.resolve({ token }), searchParams: Promise.resolve({}) })
  return renderWithIntl(page as ReactElement)
}

beforeEach(() => {
  vi.clearAllMocks()
  vi.useFakeTimers({ now: new Date('2026-12-28T08:00:00Z'), toFake: ['Date'] })
  fake.campaigns.mockResolvedValue([campaign])
  vi.spyOn(console, 'error').mockImplementation(() => {})
})

describe('getCouponInfo', () => {
  it.each(['', 'abc', TOKEN.slice(1), `${TOKEN}A`, 'K7MP-42QX', `https://qadam.example/coupon/${TOKEN}`, '../admin'])(
    '«%s» is no token, and nobody asks for it',
    async (token) => {
      const db = given(info())
      expect(await getCouponInfo(token, 'ru')).toBeNull()
      expect(db.asked).toEqual([])
    },
  )

  it('a stranger learns only that there is such a coupon', async () => {
    given(info())
    expect(await getCouponInfo(TOKEN, 'ru')).toEqual({ for: 'stranger' })
  })

  it('the holder is told which campaign it is of, somebody who scans for it what is behind it', async () => {
    const { asked } = given(info({ is_mine: true, status: 'active' }))
    expect(await getCouponInfo(TOKEN, 'ru')).toEqual({ for: 'holder', slug: 'binom' })
    // The filters of a table stand in the address of the question, and addresses are logged
    expect(asked.map(({ from, calls }) => [from, JSON.stringify(calls).includes(TOKEN)])).toEqual([
      ['rpc:coupon_public_info', false],
      ['coupons', false],
    ])
    expect(callOf(asked[1]!, 'eq')).toEqual(['user_id', student.id])
    given(info({ can_redeem: true, status: 'redeemed', redeemed_at: '2026-12-28T07:00:00Z' }))
    expect(await getCouponInfo(TOKEN, 'kk')).toEqual({
      for: 'scanner',
      title: 'Запуск',
      prize: 'Тоқаш + шырын',
      status: 'redeemed',
      redeemedAt: '2026-12-28T07:00:00Z',
    })
  })

  it('a database that does not answer is no «not found», and the token is in no message', async () => {
    fake.db = mockDb(() => refused(`timeout ${TOKEN}`, '57014'))
    await expect(getCouponInfo(TOKEN, 'ru')).rejects.toThrow(/^launch\.coupon_info: 57014$/)
  })
})

describe('the page', () => {
  it('has one title for everybody, without the token and without a name', async () => {
    expect(await generateMetadata()).toEqual({ title: 'Это купон Qadam' })
  })

  it('sends the holder to the own coupon', async () => {
    given(info({ is_mine: true, status: 'active' }))
    await expect(open()).rejects.toThrow('REDIRECT /me/coupon?c=binom')
  })

  it('tells a stranger what this is, and nothing of the coupon', async () => {
    given(info())
    const { container } = await open()
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('Это купон Qadam')
    const words = textOf(screen.getByTestId('coupon-info'))
    expect(words).toContain('Погасить его может только волонтёр-координатор у буфета.')
    expect(words).toContain('Qadam — школьная платформа волонтёрства, проектов и исследований.')
    expect(container.innerHTML).not.toMatch(/Запуск|Выпечка|AbCdEf/)
    expect(screen.queryByRole('button')).toBeNull()
    expect(fake.campaigns).not.toHaveBeenCalled()
  })

  it('a wrong code says where the right one is', async () => {
    given(null)
    await open()
    expect(textOf(screen.getByTestId('coupon-info-not-found'))).toBe(
      'Купон не найден. Открой его в приложении: Qadam → Мой купон.',
    )
  })
})

const row = (over: Partial<RedeemRow> = {}): RedeemRow => ({
  result: 'redeemed',
  reason: null,
  redeemed_at: '2026-12-28T06:04:12.000Z',
  seconds_since_redeemed: 0,
  redeemed_by_me: true,
  redeemed_by_name: 'Тимур А.',
  holder_first_name: 'Аружан',
  holder_grade: 9,
  campaign_title: 'Запуск',
  campaign_id: 'campaign-1',
  is_test: false,
  scan_ref: 7,
  ...over,
})
const answers = (over: Partial<RedeemRow> = {}, ms = 210) =>
  fake.redeem.mockResolvedValue({ kind: 'row', row: row(over), ms })
const redeem = () => act(async () => fireEvent.click(screen.getByTestId('coupon-info-redeem')))

describe('for somebody who scans for the campaign', () => {
  beforeEach(() => {
    given(info({ can_redeem: true, status: 'active' }))
    vi.setSystemTime('2026-12-28T08:00:00Z') // 13:00 in Almaty: what is of another day names the day
  })
  afterEach(() => void vi.useRealTimers())

  it('asks first: opening it redeems nothing and is no scan', async () => {
    const { container } = await open()
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('Погасить купон?')
    expect(textOf(screen.getByTestId('coupon-info'))).toContain('Ты координатор акции «Запуск».')
    expect(container.querySelector('main')!.dataset.cta).toBe('none') // the black button of the page is «Погасить»
    expect(screen.getByRole('link', { name: 'Открыть сканер' }).getAttribute('href')).toBe('/scan?c=binom')
    expect(fake.redeem).not.toHaveBeenCalled()
    expect(fake.latency).not.toHaveBeenCalled()
  })

  it('a tap redeems it, and what follows is the green screen of the scanner', async () => {
    answers()
    await open()
    await redeem()
    expect(fake.redeem.mock.calls.map(([, value]) => value)).toEqual([TOKEN])
    const words = textOf(screen.getByTestId('scan-result-valid'))
    expect(words).toContain('Купон действителен — выдать позицию')
    expect(words).toContain('11:04 · Аружан, 9 класс')
    expect(screen.getByRole('heading', { level: 1 })).toBeTruthy()
    expect(fake.latency).toHaveBeenCalledWith('report_scan_latency', { p_scan_ref: 7, p_ms: 210 })
    expect(fake.scan).toHaveBeenCalledWith({ result: 'redeemed', redeemedByMe: true, latencyMs: 210 })
    fireEvent.click(screen.getByTestId('scan-result-button'))
    expect(fake.replace).toHaveBeenCalledWith('/scan?c=binom') // never back to an address with a token
  })

  describe('as this phone behaves in the scanner', () => {
    beforeEach(() => void vi.useFakeTimers())
    afterEach(() => setScanPrefs({ sound: false, autoReturn: true }))
    const wait = (ms: number) => act(async () => void (await vi.advanceTimersByTimeAsync(ms)))

    it('goes on by itself 2.5 s after green, once', async () => {
      answers()
      await open()
      await redeem()
      await wait(2400)
      expect(fake.replace).not.toHaveBeenCalled()
      await wait(200)
      fireEvent.click(screen.getByTestId('scan-result-button'))
      expect(fake.replace.mock.calls).toEqual([['/scan?c=binom']])
      expect(fake.wake).not.toHaveBeenCalled() // without a sound unless somebody wants one
      expect(fake.sound).not.toHaveBeenCalled()
    })

    it('stays where «Автопереход к камере» is off, and on every other colour', async () => {
      setScanPrefs({ autoReturn: false })
      answers()
      const { unmount } = await open()
      await redeem()
      await wait(10_000)
      expect(screen.getByTestId('scan-result-valid')).toBeTruthy()
      unmount()
      setScanPrefs({ autoReturn: true })
      answers({ result: 'already_used', redeemed_by_me: false, seconds_since_redeemed: 5 })
      await open()
      await redeem()
      await wait(10_000)
      expect(screen.getByTestId('scan-result-used')).toBeTruthy()
      expect(fake.replace).not.toHaveBeenCalled()
    })

    it('with a sound where it is switched on, woken by the tap itself', async () => {
      setScanPrefs({ sound: true })
      fake.redeem.mockReturnValue(new Promise(() => {}))
      await open()
      expect(fake.wake).not.toHaveBeenCalled()
      await redeem()
      expect(fake.wake).toHaveBeenCalledTimes(1)
    })
  })

  it('two taps are one question', async () => {
    fake.redeem.mockReturnValue(new Promise(() => {}))
    await open()
    await redeem()
    await redeem()
    expect(fake.redeem).toHaveBeenCalledTimes(1)
    expect(screen.queryByRole('alert')).toBeNull() // no colour before the database has spoken
  })

  it.each([
    [{ result: 'already_used', redeemed_by_me: false, seconds_since_redeemed: 5 }, 'used'],
    [{ result: 'already_used', redeemed_by_me: true, seconds_since_redeemed: 5 }, 'given-by-you'],
    [{ result: 'campaign_closed', reason: 'ended' }, 'closed'],
    [{ result: 'not_authorized', reason: 'no_grant' }, 'no-access'],
    [{ result: 'invalid', reason: 'void' }, 'void'],
  ] as const)('%o → %s', async (over, screenId) => {
    answers(over)
    await open()
    await redeem()
    expect(screen.getByTestId(`scan-result-${screenId}`)).toBeTruthy()
  })

  it('a time that was moved since the page was opened: only what the answer knows is said', async () => {
    const closed = { kind: 'row', row: row({ result: 'campaign_closed', reason: 'ended' }), ms: 210 } as const
    fake.redeem.mockResolvedValueOnce({ ...closed, times: { startsAt: null, endsAt: '2026-12-28T07:45:00Z' } })
    const { unmount } = await open()
    await redeem()
    expect(textOf(screen.getByTestId('scan-result-closed'))).toContain('Купоны принимались до 12:45.')
    unmount()
    fake.redeem.mockResolvedValueOnce({ ...closed, times: null })
    await open()
    await redeem()
    expect(textOf(screen.getByTestId('scan-result-closed'))).not.toMatch(/\d\d:\d\d/)
  })

  it('too many in a minute', async () => {
    fake.redeem.mockResolvedValue({ kind: 'rateLimited' })
    await open()
    await redeem()
    expect(screen.getByTestId('scan-result-slow-down')).toBeTruthy()
    expect(fake.scan).not.toHaveBeenCalled()
  })

  it('no answer is neither green nor red: the same coupon is asked again from the sheet', async () => {
    fake.redeem.mockResolvedValueOnce({ kind: 'timeout' })
    answers({ result: 'already_used', seconds_since_redeemed: 20 })
    await open()
    await redeem()
    expect(screen.queryByRole('alert')).toBeNull()
    expect(textOf(screen.getByTestId('scan-timeout-sheet'))).toContain(ru.launch.scan.timeoutBody)
    await act(async () => fireEvent.click(screen.getByTestId('scan-retry')))
    expect(fake.redeem.mock.calls.map(([, value]) => value)).toEqual([TOKEN, TOKEN])
    expect(screen.getByTestId('scan-result-given-by-you')).toBeTruthy()
  })

  it('a session that is over leads through /login to the scanner, without the token', async () => {
    fake.redeem.mockResolvedValue({ kind: 'signedOut' })
    await open()
    await redeem()
    const link = screen.getByRole('link', { name: 'Войти' }).getAttribute('href')
    expect(link).toBe('/login?next=%2Fscan%3Fc%3Dbinom')
  })

  it('leaving gives the question up', async () => {
    fake.redeem.mockReturnValue(new Promise(() => {}))
    const { unmount } = await open()
    await redeem()
    const { signal } = fake.redeem.mock.calls[0]![2]
    expect(signal!.aborted).toBe(false)
    unmount()
    expect(signal!.aborted).toBe(true)
  })

  it('the campaign of the answer counts when two have the same title', async () => {
    fake.campaigns.mockResolvedValue([campaign, { ...campaign, id: 'campaign-2', slug: 'spring' }])
    answers({ campaign_id: 'campaign-2' })
    await open()
    await redeem()
    fireEvent.click(screen.getByTestId('scan-result-button'))
    expect(fake.replace).toHaveBeenCalledWith('/scan?c=spring')
  })

  it.each([
    [{ status: 'redeemed', redeemed_at: '2026-12-28T07:00:00Z' }, 'scan-result-used', 'Погашен в 12:00'],
    [{ status: 'redeemed', redeemed_at: '2026-12-27T07:00:00Z' }, 'scan-result-used', 'Погашен 27.12 в 12:00'],
    [{ status: 'void' }, 'scan-result-void', 'Купон аннулирован'],
  ])('%o is red at once, without a question to the database', async (over, screenId, words) => {
    given(info({ can_redeem: true, ...over }))
    await open()
    expect(textOf(screen.getByTestId(screenId))).toContain(words)
    expect(screen.getByRole('heading', { level: 1 })).toBeTruthy()
    fireEvent.click(screen.getByTestId('scan-result-button'))
    expect(fake.replace).toHaveBeenCalledWith('/scan?c=binom')
    expect(fake.redeem).not.toHaveBeenCalled()
  })

  it('of a campaign that was stopped: the question stays, the scanner decides', async () => {
    fake.campaigns.mockResolvedValue([])
    answers({ result: 'campaign_closed', reason: 'stopped' })
    await open()
    expect(screen.getByRole('link', { name: 'Открыть сканер' }).getAttribute('href')).toBe('/scan')
    await redeem()
    expect(textOf(screen.getByTestId('scan-result-closed'))).toContain(ru.launch.result.stoppedBody)
  })
})
