import { AuthRetryableFetchError } from '@supabase/supabase-js'
import { act, fireEvent, render, screen } from '@testing-library/react'
import { StrictMode } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { CouponCard } from '@/components/launch/coupon-card'
import { ToastProvider } from '@/components/ui/toast'
import { CARD_POLL_MS, CARD_POLL_OFTEN_FOR_MS, CARD_POLL_SELDOM_MS } from '@/features/launch/config'
import type { CouponPage } from '@/features/launch/types'
import { inIntl, renderWithIntl } from '../render'

type Answer = { data: object | null; error: object | null; status: number }
type Asked = { table: string; columns: string; id: string }
const fake = vi.hoisted(() => ({
  answer: vi.fn<(table: string) => Promise<unknown>>(),
  asked: [] as { table: string; columns: string; id: string }[],
  refresh: vi.fn(),
  timing: vi.fn(async () => ({ ok: true })),
  signOut: vi.fn(async () => {}),
  leave: vi.fn(() => new Promise(() => {})),
  session: vi.fn<() => Promise<{ error: Error | null }>>(),
}))
vi.mock('@/lib/supabase/client', () => ({
  createClient: () => ({
    auth: { getSession: fake.session },
    from: (table: string) => {
      const asked: Asked = { table, columns: '', id: '' }
      let given: AbortSignal
      const query = {
        select: (columns: string) => Object.assign(asked, { columns }) && query,
        eq: (_: string, id: string) => Object.assign(asked, { id }) && query,
        abortSignal: (signal: AbortSignal) => (given = signal) && query,
        // Like supabase-js: a question that was given up answers with an error
        maybeSingle: () => {
          fake.asked.push(asked)
          return Promise.race([
            fake.answer(table),
            new Promise((resolve) =>
              given.addEventListener('abort', () => resolve({ data: null, error: { message: 'aborted' }, status: 0 })),
            ),
          ])
        },
      }
      return query
    },
  }),
}))
vi.mock('next/navigation', async (original) => ({
  ...(await original<object>()),
  useRouter: () => ({ refresh: fake.refresh }),
  unstable_rethrow: () => {},
}))
vi.mock('@/features/launch/telemetry', () => ({ reportCouponTiming: fake.timing }))
vi.mock('@/features/auth/actions', () => ({ signOut: fake.signOut, signOutEverywhere: vi.fn() }))
vi.mock('@/features/auth/leave', () => ({ leave: fake.leave }))

const SVG = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 41 41"></svg>'
const COUPON = '7a0f6f0e-3c1b-4c53-9a6e-0a5c1f1d2e4a'
const CAMPAIGN = '7a0f6f0e-3c1b-4c53-9a6e-0a5c1f1d2e3f'
const KEY = 'qadam:coupon:v1:binom'
const GO = 'qadam:go:binom'

let page = 0
type Over = { campaign?: Partial<CouponPage['campaign']>; coupon?: Partial<CouponPage['coupon']>; state?: 'ended' }
/** 11:04:31 in Almaty; every page is made at a moment of its own, as in life */
const couponPage = ({ campaign, coupon, state }: Over = {}): CouponPage => ({
  serverNow: new Date(Date.UTC(2026, 11, 28, 6, 4, 31, ++page)).toISOString(),
  state: state ?? 'active',
  values: { slug: 'binom', school: 'BINOM', max: 300, time: null, email: null },
  campaign: {
    id: CAMPAIGN,
    slug: 'binom',
    title: 'Запуск',
    school: 'BINOM',
    prize: '1 позиция: выпечка + сок',
    place: 'Буфет, 1 этаж',
    isTest: false,
    window: {
      status: 'live',
      registration_starts_at: null,
      registration_ends_at: null,
      redeem_ends_at: '2026-12-28T10:30:00.000Z',
      issuance_paused: false,
      max_coupons: 300,
      issued_count: 132,
    },
    max: 300,
    opensAt: null,
    redeemUntil: '15:30',
    ...campaign,
  },
  coupon: {
    id: COUPON,
    status: 'active',
    isTest: false,
    shortCode: 'K7MP-42QX',
    redeemedAt: null,
    redeemedTime: null,
    qrSvg: SVG,
    holder: { firstName: 'Аружан', grade: '9 класс' },
    offline: {
      token: 'AbCdEfGhIjKlMnOpQrSt_-',
      short_code: 'K7MP-42QX',
      prize_label: '1 позиция: выпечка + сок',
      redeem_location: 'Буфет, 1 этаж',
      redeem_ends_at: '2026-12-28T10:30:00.000Z',
      holder: { first_name: 'Аружан', grade: 9 },
      status: 'active',
      qr_svg: SVG,
    },
    ...coupon,
  },
})

const row = (data: object | null, status = 200): Answer => ({ data, error: null, status })
const GOOD = row({ status: 'active', redeemed_at: null })
const USED = row({ status: 'redeemed', redeemed_at: '2026-12-28T06:05:40.000Z' })
const says = (coupons: Answer | Promise<never>, campaigns: Answer = row(null)) =>
  fake.answer.mockImplementation(async (table) => (table === 'coupons' ? coupons : campaigns))
const questions = () => fake.asked.filter(({ table }) => table === 'coupons').length

let visibility: DocumentVisibilityState = 'visible'
let online = true
const vibrate = vi.fn()
const wakeLock = { release: vi.fn(async () => {}), request: vi.fn() }
const pass = (ms: number) => act(() => vi.advanceTimersByTimeAsync(ms))
const show = (state: DocumentVisibilityState) =>
  act(async () => {
    visibility = state
    document.dispatchEvent(new Event('visibilitychange'))
  })
const setOnline = (value: boolean) =>
  act(async () => {
    online = value
    window.dispatchEvent(new Event(value ? 'online' : 'offline'))
  })
const card = () => screen.getByTestId('coupon-card')
const status = () => card().dataset.status
const saved = () => JSON.parse(localStorage.getItem(KEY)!)
const inside = (data: CouponPage) => (
  <ToastProvider>
    <CouponCard data={data} action={<p data-testid="telegram" />} />
  </ToastProvider>
)
async function open(data = couponPage()) {
  const view = renderWithIntl(inside(data))
  await pass(0)
  return { ...view, again: (next: CouponPage) => view.rerender(inIntl(inside(next))) }
}

beforeEach(() => {
  vi.useFakeTimers()
  vi.setSystemTime('2026-12-28T02:10:00.000Z') // a phone that is almost four hours slow
  localStorage.clear()
  fake.asked.length = 0
  visibility = 'visible'
  online = true
  for (const mock of [fake.answer, fake.refresh, fake.timing, fake.signOut, fake.leave, vibrate]) mock.mockClear()
  says(GOOD)
  fake.session.mockResolvedValue({ error: null })
  vi.spyOn(document, 'visibilityState', 'get').mockImplementation(() => visibility)
  Object.defineProperty(navigator, 'onLine', { configurable: true, get: () => online })
  Object.defineProperty(navigator, 'vibrate', { configurable: true, value: vibrate })
  wakeLock.release.mockClear()
  wakeLock.request.mockReset().mockResolvedValue({ released: false, release: wakeLock.release })
  Object.defineProperty(navigator, 'wakeLock', { configurable: true, value: wakeLock })
})
afterEach(() => {
  vi.useRealTimers()
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
  for (const key of ['onLine', 'vibrate', 'wakeLock']) Reflect.deleteProperty(navigator, key)
})

describe('a coupon that is good (docs/02 §5.7.8)', () => {
  it('shows the code, whose it is, what for and until when', async () => {
    await open()
    expect(status()).toBe('active')
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('Купон в буфет')
    const qr = screen.getByRole('img', { name: 'QR-код купона' })
    expect(qr).toBe(screen.getByTestId('coupon-qr'))
    expect(qr.innerHTML).toContain('<svg')
    expect(screen.getByTestId('coupon-short-code').textContent).toBe('K7MP-42QX')
    expect(screen.getByTestId('coupon-holder').textContent).toBe('Аружан · 9 класс')
    expect(screen.getByTestId('coupon-card-status').textContent).toBe('Активен')
    expect(card().textContent).toContain('1 позиция: выпечка + сок')
    expect(card().textContent).toContain('Действует до 15:30 · Буфет, 1 этаж')
    expect(screen.queryByTestId('coupon-test-ribbon')).toBeNull()
    expect(screen.queryByTestId('coupon-offline-banner')).toBeNull()
    expect(screen.getByTestId('telegram')).toBeTruthy()
  })

  it('leaves out what is not known, and says that a test is a test', async () => {
    const plain = couponPage()
    await open(
      couponPage({
        campaign: { place: '', window: { ...plain.campaign.window, redeem_ends_at: null } },
        coupon: { isTest: true, holder: { firstName: 'Аружан', grade: null } },
      }),
    )
    expect(screen.getByTestId('coupon-holder').textContent).toBe('Аружан')
    expect(card().textContent).not.toContain('Действует до')
    expect(screen.getByTestId('coupon-test-ribbon').textContent).toBe('Тестовый купон')
  })

  it('the clock runs from the time of the server, second by second, whatever the phone thinks', async () => {
    await open()
    const clock = () => screen.getByTestId('coupon-clock').textContent
    expect(clock()).toBe('11:04:31')
    await pass(1_000)
    expect(clock()).toBe('11:04:32')
    await pass(28_000)
    expect(clock()).toBe('11:05:00')
    expect(screen.getByTestId('coupon-clock').getAttribute('aria-hidden')).toBe('true')
  })

  it('a second does not draw the code anew', async () => {
    await open()
    const svg = screen.getByTestId('coupon-qr').firstElementChild
    await pass(10_000)
    expect(screen.getByTestId('coupon-qr').firstElementChild).toBe(svg)
  })

  it('keeps the screen on while it is good', async () => {
    await open()
    expect(wakeLock.request).toHaveBeenCalledTimes(1)
    says(USED)
    await pass(CARD_POLL_MS)
    expect(wakeLock.release).toHaveBeenCalledTimes(1)
  })

  it('signs out to the page of the campaign', async () => {
    await open()
    await act(async () => fireEvent.click(screen.getByTestId('coupon-sign-out')))
    expect(fake.signOut).toHaveBeenCalledTimes(1)
    expect(fake.leave).toHaveBeenCalledExactlyOnceWith('/go/binom')
  })
})

describe('asking the database (docs/04 §5.10 item 3)', () => {
  it('names two columns and the coupon, often for three minutes and then seldom', async () => {
    await open()
    expect(fake.asked).toEqual([{ table: 'coupons', columns: 'status, redeemed_at', id: COUPON }])
    await pass(CARD_POLL_OFTEN_FOR_MS - 1)
    expect(questions()).toBe(CARD_POLL_OFTEN_FOR_MS / CARD_POLL_MS)
    const before = questions()
    await pass(CARD_POLL_SELDOM_MS * 4)
    expect(questions() - before).toBeGreaterThanOrEqual(4)
    expect(questions() - before).toBeLessThanOrEqual(5)
  })

  it('is quiet in the pocket, asks at once when the phone comes out, and often again', async () => {
    await open()
    await pass(CARD_POLL_OFTEN_FOR_MS + CARD_POLL_SELDOM_MS)
    await show('hidden')
    const before = questions()
    await pass(600_000)
    expect(questions()).toBe(before)
    says(USED)
    await show('visible')
    expect(questions()).toBe(before + 1)
    expect(status()).toBe('redeemed')
  })

  it('comes back to the quick pace after the pocket', async () => {
    await open()
    await pass(CARD_POLL_OFTEN_FOR_MS + CARD_POLL_SELDOM_MS)
    await show('hidden')
    await show('visible')
    const before = questions()
    await pass(CARD_POLL_MS * 3)
    expect(questions() - before).toBeGreaterThanOrEqual(3)
  })

  it('reads the page again, once, when there is no such row any more', async () => {
    says(row(null))
    const { again } = await open()
    await pass(CARD_POLL_MS * 3)
    expect(fake.refresh).toHaveBeenCalledTimes(1)
    expect(status()).toBe('active')
    again(couponPage()) // the answer of the server to it: the row is still not there for the browser
    await pass(CARD_POLL_MS * 3)
    expect(fake.refresh).toHaveBeenCalledTimes(2)
  })
})

describe('while Auth is busy and the phone gets no new token (docs/04 FM-19)', () => {
  it('no row for a guest says nothing about the coupon: the code stays, and the phone asks on', async () => {
    fake.session.mockResolvedValue({ error: new AuthRetryableFetchError('HTTP 503', 503) })
    says(row(null))
    await open()
    await pass(CARD_POLL_MS * 5)
    expect(fake.refresh).not.toHaveBeenCalled()
    expect(status()).toBe('active')
    expect(screen.getByTestId('coupon-offline-banner')).toBeTruthy()
    fake.session.mockResolvedValue({ error: null })
    says(GOOD)
    await pass(CARD_POLL_MS)
    expect(screen.queryByTestId('coupon-offline-banner')).toBeNull()
  })
})

describe('the scan at the buffet', () => {
  it('turns the card, takes the code away and is felt once', async () => {
    await open()
    says(USED)
    await pass(CARD_POLL_MS)
    expect(status()).toBe('redeemed')
    expect(screen.queryByTestId('coupon-qr')).toBeNull()
    expect(card().innerHTML).not.toContain('viewBox="0 0 41 41"')
    expect(screen.getByTestId('coupon-card-status').textContent).toBe('Погашен · 11:05')
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('Купон использован')
    expect(card().textContent).toContain('Погашен сегодня в 11:05. Приятного аппетита!')
    expect(card().querySelector('.starting\\:rotate-y-90')).toBeTruthy()
    expect(vibrate).toHaveBeenCalledExactlyOnceWith(60)
    const before = questions()
    await pass(600_000)
    expect(questions()).toBe(before) // nothing can change any more
    expect(vibrate).toHaveBeenCalledTimes(1)
  })

  it('has the picture of the other side before the card turns', async () => {
    const loaded: string[] = []
    vi.stubGlobal(
      'Image',
      class {
        set src(url: string) {
          loaded.push(url)
        }
      },
    )
    await open()
    expect(loaded).toEqual(['/art/party.webp'])
    says(USED)
    await pass(CARD_POLL_MS)
    expect(card().querySelector('img')!.getAttribute('src')).toBe(loaded[0])
  })

  it('a coupon that was used before lies there without a turn and without a tremble', async () => {
    await open(couponPage({ coupon: { status: 'redeemed', redeemedAt: '2026-12-28T06:01:00.000Z' } }))
    expect(status()).toBe('redeemed')
    expect(card().querySelector('.starting\\:rotate-y-90')).toBeNull()
    expect(vibrate).not.toHaveBeenCalled()
    expect(questions()).toBe(0)
    expect(wakeLock.request).not.toHaveBeenCalled()
  })

  it('on another day it does not say «сегодня»', async () => {
    await open(couponPage({ coupon: { status: 'redeemed', redeemedAt: '2026-12-26T19:30:00.000Z' } }))
    // 19:30 UTC on the 26th is the 27th in Almaty
    expect(card().textContent).toContain('Погашен 27.12 в 00:30.')
    expect(card().textContent).not.toContain('сегодня')
  })

  it('a coupon that was taken away says where to go', async () => {
    await open()
    says(row({ status: 'void', redeemed_at: null }))
    await pass(CARD_POLL_MS)
    expect(status()).toBe('void')
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('Купон аннулирован')
    expect(screen.queryByTestId('coupon-qr')).toBeNull()
    expect(vibrate).not.toHaveBeenCalled()
  })

  it('and comes back by itself when the organiser gives it back', async () => {
    await open(couponPage({ coupon: { status: 'void' } }))
    says(row({ status: 'void', redeemed_at: null }))
    await pass(CARD_POLL_SELDOM_MS)
    expect(status()).toBe('void')
    says(GOOD)
    await pass(CARD_POLL_SELDOM_MS)
    expect(status()).toBe('active')
    expect(screen.getByTestId('coupon-qr')).toBeTruthy()
    expect(saved()).toMatchObject({ status: 'active', qr_svg: SVG })
  })
})

describe('without network', () => {
  it('keeps the code on the screen and says what it is', async () => {
    await open()
    await setOnline(false)
    expect(screen.getByTestId('coupon-offline-banner').textContent).toBe('Нет интернета — показан сохранённый купон')
    expect(screen.getByTestId('coupon-qr')).toBeTruthy()
    await setOnline(true)
    expect(screen.queryByTestId('coupon-offline-banner')).toBeNull()
  })

  it('a network that never answers counts as none, and is asked again', async () => {
    await open()
    says(new Promise<never>(() => {}))
    await pass(CARD_POLL_MS + 8_000)
    expect(screen.getByTestId('coupon-offline-banner')).toBeTruthy()
    says(USED)
    await pass(CARD_POLL_MS)
    expect(status()).toBe('redeemed')
  })

  it('a question the page itself took back says nothing about the network', async () => {
    says(new Promise<never>(() => {}))
    render(<StrictMode>{inIntl(inside(couponPage()))}</StrictMode>) // starts everything twice: the first question is taken back
    await pass(0)
    expect(questions()).toBe(2)
    expect(screen.queryByTestId('coupon-offline-banner')).toBeNull()
    await show('hidden')
    await show('visible')
    expect(questions()).toBe(3)
    expect(screen.queryByTestId('coupon-offline-banner')).toBeNull()
  })

  it('asks at once when the network is back', async () => {
    await open()
    await pass(CARD_POLL_OFTEN_FOR_MS + 1_000)
    await setOnline(false)
    says(USED)
    await setOnline(true)
    expect(status()).toBe('redeemed')
  })
})

describe('the end of the time', () => {
  const soon = () => {
    const data = couponPage()
    data.campaign.window.redeem_ends_at = '2026-12-28T06:05:00.000Z'
    return data
  }

  it('comes on the second, by the clock of the server', async () => {
    says(GOOD, row({ redeem_ends_at: '2026-12-28T06:05:00.000Z' }))
    await open(soon())
    await pass(28_000)
    expect(status()).toBe('active')
    await pass(1_000)
    expect(status()).toBe('ended')
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('Акция завершена')
    expect(card().textContent).toContain('Купон действовал до 11:05.')
    expect(screen.queryByTestId('coupon-qr')).toBeNull()
  })

  it('is asked for again: half an hour more brings the code back', async () => {
    says(GOOD, row({ redeem_ends_at: '2026-12-28T06:35:00.000Z' }))
    await open(soon())
    await pass(29_000)
    expect(status()).toBe('ended')
    await pass(CARD_POLL_MS)
    expect(fake.asked).toContainEqual({ table: 'campaigns', columns: 'redeem_ends_at', id: CAMPAIGN })
    expect(status()).toBe('active')
    expect(screen.getByTestId('coupon-qr')).toBeTruthy()
    expect(card().textContent).toContain('Действует до 11:35')
    expect(saved()).toMatchObject({ redeem_ends_at: '2026-12-28T06:35:00.000Z', qr_svg: SVG })
  })

  it('on another day comes with its date, before and after', async () => {
    const data = couponPage()
    data.campaign.window.redeem_ends_at = '2026-12-30T12:30:00.000Z'
    await open(data)
    expect(card().textContent).toContain('Действует до 30.12, 17:30 · Буфет, 1 этаж')
    const late = couponPage({ state: 'ended' })
    late.campaign.window.redeem_ends_at = '2026-12-26T09:00:00.000Z'
    await open(late)
    expect(screen.getByText('Купон действовал до 26.12, 14:00.', { exact: false })).toBeTruthy()
  })

  it('a page that comes late is over at once', async () => {
    const data = couponPage({ state: 'ended' })
    data.campaign.window.redeem_ends_at = '2026-12-28T06:00:00.000Z'
    await open(data)
    expect(status()).toBe('ended')
  })
})

describe('the copy on the phone (docs/03 §11.4)', () => {
  it('holds what the offline page draws, and says so', async () => {
    const data = couponPage()
    await open(data)
    expect(saved()).toEqual({ ...data.coupon.offline, saved_at: expect.any(String) })
    expect(Number.isNaN(Date.parse(saved().saved_at))).toBe(false)
    expect(card().textContent).toContain('Купон сохранён на телефоне и откроется без интернета.')
  })

  it('loses its code together with the coupon', async () => {
    await open()
    says(USED)
    await pass(CARD_POLL_MS)
    expect(saved()).toMatchObject({ status: 'redeemed', qr_svg: '', short_code: 'K7MP-42QX' })
  })

  it('promises nothing where storage is blocked, and works', async () => {
    vi.spyOn(window, 'localStorage', 'get').mockImplementation(() => {
      throw new DOMException('blocked', 'SecurityError')
    })
    await open()
    expect(status()).toBe('active')
    expect(card().textContent).not.toContain('Купон сохранён')
  })
})

describe('how long it took from the big screen (docs/04 §12.2)', () => {
  const noted = (value: unknown) => localStorage.setItem(GO, JSON.stringify(value))

  it('is told once, by the phone that came through /go', async () => {
    noted({ src: 'poster', t0: Date.now() - 41_250 })
    const data = couponPage()
    render(<StrictMode>{inIntl(inside(data))}</StrictMode>).unmount()
    await open(data)
    expect(fake.timing).toHaveBeenCalledExactlyOnceWith({ couponId: COUPON, ms: 41_250, src: 'poster' })
    expect(localStorage.getItem(GO)).toBeNull()
  })

  it.each([
    ['nothing', null],
    ['something else', 'later'],
    ['no time', { src: 'poster' }],
    ['a time in words', { src: 'poster', t0: 'yesterday' }],
  ])('says nothing for %s', async (_, value) => {
    if (value !== null) noted(value)
    await open()
    expect(fake.timing).not.toHaveBeenCalled()
  })

  it('a source nobody knows is the screen, and a lost message is no trouble', async () => {
    noted({ src: 'elsewhere', t0: Date.now() - 1_000 })
    fake.timing.mockRejectedValueOnce(new Error('offline'))
    await open()
    expect(fake.timing).toHaveBeenCalledExactlyOnceWith({ couponId: COUPON, ms: 1_000, src: 'screen' })
    expect(status()).toBe('active')
  })
})
