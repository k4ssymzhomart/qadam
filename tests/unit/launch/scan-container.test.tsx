import { act, fireEvent, render, screen, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { redeemRow } from '@/app/dev/ui/_sections/launch-samples'
import { CouponScanner } from '@/features/launch/components/coupon-scanner'
import { AUTO_RETURN_MS, COORDINATOR_POLL_MS, DEDUPE_MS, LATENCY_MAX_MS } from '@/features/launch/config'
import type { RedeemAnswer, RedeemTimes } from '@/features/launch/redeem'
import type { RedeemRow } from '@/features/launch/scan-contract'
import { setScanPrefs } from '@/features/launch/scan-prefs'
import type { CoordinatorStats, ScanCampaign } from '@/features/launch/types'
import { inIntl } from '../render'

const fake = vi.hoisted(() => ({
  redeem: vi.fn(),
  rpc: vi.fn(),
  track: vi.fn(async () => ({ ok: true })),
  play: vi.fn(async () => {}),
  wake: vi.fn(),
}))
vi.mock('@/features/launch/redeem', () => ({ redeemWithRetry: fake.redeem }))
vi.mock('@/features/launch/telemetry', () => ({ trackCouponScan: fake.track }))
vi.mock('@/components/qr/scan-sound', () => ({ playScanSound: fake.play, wakeScanSound: fake.wake }))
vi.mock('@/lib/supabase/client', () => ({
  createClient: () => ({
    rpc: (name: string, args: object) => {
      const answer = Promise.resolve(fake.rpc(name, args))
      return Object.assign(answer, { abortSignal: () => answer })
    },
  }),
}))
vi.mock('barcode-detector/ponyfill', () => ({
  ZXING_WASM_VERSION: '3.1.9',
  prepareZXingModule: async () => ({}),
  purgeZXingModule: () => {},
  BarcodeDetector: class {
    detect = async () => []
  },
}))

const NOW = '2026-12-28T06:04:31.000Z' // 11:04:31 in Almaty
const A = 'AbCdEfGhIjKlMnOpQrSt_-'
const B = 'BbCdEfGhIjKlMnOpQrSt_-'
const urlOf = (token: string) => `https://qadam.example/coupon/${token}`

const BUFFET: ScanCampaign = {
  id: redeemRow().campaign_id!,
  slug: 'binom',
  title: 'Буфет · BINOM',
  prize: '1 позиция: выпечка + сок',
  isTest: false,
  startsAt: '2026-12-28T06:00:00.000Z',
  endsAt: '2026-12-28T10:30:00.000Z',
}
const FAIR: ScanCampaign = {
  ...BUFFET,
  id: '7a0f6f0e-3c1b-4c53-9a6e-0a5c1f1d2e40',
  slug: 'fair',
  title: 'Ярмарка',
  prize: 'Горячий шоколад',
  startsAt: '2026-12-28T09:00:00.000Z',
}
const STATS: CoordinatorStats = {
  issued: 132,
  redeemed: 90,
  my_redeemed: 41,
  blocked_repeats: 3,
  per_coordinator: [
    { name: 'Тимур А.', redeemed: 41 },
    { name: 'Дана К.', redeemed: 49 },
  ],
  server_time: NOW,
}

const answer = (row: Partial<RedeemRow> = {}, ms = 180): RedeemAnswer => ({ kind: 'row', row: redeemRow(row), ms })
/** «Closed» comes with the times that the campaign has now, or with none when nobody answered in time */
const closed = (reason: 'not_started' | 'ended', times: RedeemTimes | null, row: Partial<RedeemRow> = {}) =>
  ({ ...answer({ ...row, result: 'campaign_closed', reason }), times }) as RedeemAnswer
/** An answer that comes when the test says so */
function later() {
  let settle: (value: RedeemAnswer) => void = () => {}
  fake.redeem.mockImplementationOnce(() => new Promise<RedeemAnswer>((resolve) => (settle = resolve)))
  return (value: RedeemAnswer) => act(async () => settle(value))
}

let online = true
let stats: CoordinatorStats | null = STATS
const pass = (ms: number) => act(() => vi.advanceTimersByTimeAsync(ms))
const scan = (text: string) => act(async () => window.__qadamScan!(text))
const setOnline = (value: boolean) =>
  act(async () => {
    online = value
    window.dispatchEvent(new Event(value ? 'online' : 'offline'))
  })
const press = async (testId: string) => {
  fireEvent.click(screen.getByTestId(testId))
  await pass(0)
}
const asked = () => fake.redeem.mock.calls.map(([, value]) => value)
const calls = (name: string) => fake.rpc.mock.calls.filter(([rpc]) => rpc === name).map(([, args]) => args)
/** A sheet stays in the page when it is closed, for the way out */
const isOpen = (testId: string) => (screen.queryByTestId(testId) as HTMLDialogElement | null)?.open === true
const region = () => screen.getByRole('region', { name: BUFFET.title })
/** «Разрешить», where it is still asked for: once allowed, the scanner opens with the camera */
const allow = async () => {
  const button = screen.queryByRole('button', { name: 'Разрешить' })
  if (button) fireEvent.click(button)
  await pass(0)
}

async function open(props: Partial<Parameters<typeof CouponScanner>[0]> = {}) {
  const view = render(
    inIntl(<CouponScanner campaign={BUFFET} campaigns={[BUFFET, FAIR]} homeHref="/home" serverNow={NOW} {...props} />),
  )
  await pass(0)
  return view
}
async function type(code: string) {
  await press('scan-manual-open')
  fireEvent.change(screen.getByTestId('scan-manual-input'), { target: { value: code } })
  fireEvent.submit(screen.getByTestId('scan-manual-input').closest('form')!)
  await pass(0)
}

beforeEach(() => {
  vi.useFakeTimers({ now: new Date(NOW) })
  vi.stubEnv('NEXT_PUBLIC_E2E', '1') // `window.__qadamScan` takes the place of the camera
  online = true
  stats = STATS
  setScanPrefs({ sound: false, autoReturn: true })
  Object.defineProperty(navigator, 'onLine', { configurable: true, get: () => online })
  fake.redeem.mockReset().mockImplementation(async () => answer())
  fake.rpc.mockReset().mockImplementation((name: string) => ({ data: name === 'campaign_live_stats' ? stats : null }))
  for (const spy of [fake.track, fake.play, fake.wake]) spy.mockClear()
  const track = Object.assign(new EventTarget(), { stop: () => {}, getCapabilities: () => ({}) })
  const getUserMedia = async () => ({ getTracks: () => [track], getVideoTracks: () => [track] })
  Object.defineProperty(navigator, 'mediaDevices', { configurable: true, value: { getUserMedia } })
  vi.spyOn(HTMLMediaElement.prototype, 'play').mockResolvedValue(undefined)
})
afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllEnvs()
  vi.restoreAllMocks()
  for (const key of ['onLine', 'mediaDevices']) Reflect.deleteProperty(navigator, key)
  window.localStorage.clear()
})

describe('one code, one question, one screen (P6-S13 … P6-S15)', () => {
  it('asks for the token of the address, turns green, and is back at the camera after 2.5 seconds', async () => {
    await open()
    await scan(urlOf(A))
    expect(asked()).toEqual([A])
    const green = screen.getByTestId('scan-result-valid')
    expect(green.textContent).toContain('1 позиция: выпечка + сок')
    expect(green.textContent).toContain('11:04 · Аружан, 9 класс')
    await pass(AUTO_RETURN_MS)
    expect(screen.queryByTestId('scan-result-valid')).toBeNull()
    expect(document.activeElement).toBe(region())
  })

  it('a coupon of another campaign shows what is handed out there, and when', async () => {
    const other = { campaign_id: FAIR.id, campaign_title: FAIR.title }
    fake.redeem.mockResolvedValueOnce(answer(other))
    fake.redeem.mockResolvedValueOnce(closed('not_started', { startsAt: FAIR.startsAt, endsAt: FAIR.endsAt }, other))
    await open()
    await scan(urlOf(A))
    expect(screen.getByTestId('scan-result-valid').textContent).toContain('Горячий шоколад')
    await press('scan-result-button')
    await scan(urlOf(B))
    expect(screen.getByTestId('scan-result-closed').textContent).toContain('Приём купонов начнётся в 14:00.')
  })

  it('names the hour that the campaign has now, never the one from when the page was opened', async () => {
    const words = () => screen.getByTestId('scan-result-closed').textContent
    fake.redeem.mockResolvedValueOnce(closed('ended', { ...BUFFET, endsAt: '2026-12-28T06:00:00.000Z' }))
    fake.redeem.mockResolvedValueOnce(closed('not_started', { ...BUFFET, startsAt: '2026-12-29T04:30:00.000Z' }))
    fake.redeem.mockResolvedValueOnce(closed('not_started', null))
    await open()
    await scan(urlOf(A)) // this page knows of 15:30
    expect(words()).toContain('Купоны принимались до 11:00.')
    await press('scan-result-button')
    await scan(urlOf(B)) // this page knows of 11:00
    expect(words()).toContain('Приём купонов начнётся 29.12 в 09:30.')
    await press('scan-result-button')
    await scan(urlOf('CbCdEfGhIjKlMnOpQrSt_-')) // the hour did not come in time
    expect(words()).toBe('Акция ещё не началасьПонятно')
  })

  it('a coupon of a campaign that this page does not know is named by its campaign, never by another prize', async () => {
    fake.redeem.mockResolvedValueOnce(answer({ campaign_id: crypto.randomUUID(), campaign_title: 'Весенняя акция' }))
    await open()
    await scan(urlOf(A))
    const green = screen.getByTestId('scan-result-valid').textContent
    expect(green).toContain('Весенняя акция')
    expect(green).not.toContain(BUFFET.prize)
  })

  it.each([
    ['https://qadam.example/go/binom', 'scan-result-registration-qr'],
    ['https://pay.kaspi.kz/x', 'scan-result-unknown'],
  ])('%s needs no question', async (text, screenId) => {
    await open()
    await scan(text)
    expect(screen.getByTestId(screenId)).toBeTruthy()
    expect(asked()).toEqual([])
    expect(calls('report_scan_latency')).toEqual([])
    expect(fake.track).not.toHaveBeenCalled()
  })

  it('the same coupon, however it is written, is left alone for four seconds after its result was closed', async () => {
    fake.redeem.mockImplementation(async () => answer({ result: 'already_used', redeemed_by_me: false }))
    await open()
    await scan('7K2F-9QX3')
    await pass(20_000) // red stays
    await press('scan-result-button')
    await pass(DEDUPE_MS - 1)
    await scan('7k2f 9qx3')
    expect(asked()).toEqual(['7K2F9QX3'])
    await pass(1)
    await scan('7K2F9QX3')
    expect(asked()).toEqual(['7K2F9QX3', '7K2F9QX3'])
  })

  it('while one question is open the next code waits for the camera to read it again', async () => {
    const come = later()
    await open()
    await scan(urlOf(A))
    await scan(urlOf(B))
    expect(asked()).toEqual([A])
    await come(answer())
    expect(screen.getByTestId('scan-result-valid')).toBeTruthy()
    await scan(urlOf(B))
    expect(asked()).toEqual([A]) // not behind a result either
  })

  it('too many scans in a minute', async () => {
    fake.redeem.mockResolvedValueOnce({ kind: 'rateLimited' })
    await open()
    await scan(urlOf(A))
    expect(screen.getByTestId('scan-result-slow-down').textContent).toContain('Подожди минуту и продолжай.')
    expect(calls('report_scan_latency')).toEqual([])
  })

  it('a grant that has ended leads home', async () => {
    fake.redeem.mockResolvedValueOnce(answer({ result: 'not_authorized', reason: 'no_grant', campaign_id: null }))
    await open()
    await scan(urlOf(A))
    expect(screen.getByTestId('scan-result-no-access')).toBeTruthy()
    expect(screen.getByTestId('scan-result-button').getAttribute('href')).toBe('/home')
  })
})

describe('no answer (P6-S15)', () => {
  it('is neither green nor red: the same code is asked again', async () => {
    fake.redeem.mockResolvedValueOnce({ kind: 'timeout' })
    await open()
    await scan(urlOf(A))
    expect(isOpen('scan-timeout-sheet')).toBe(true)
    expect(screen.queryByRole('alert')).toBeNull()
    await scan(urlOf(B)) // nothing is read behind the sheet
    expect(asked()).toEqual([A])

    const come = later()
    await press('scan-retry')
    expect(asked()).toEqual([A, A])
    expect(screen.getByTestId('scan-retry')).toHaveProperty('disabled', false) // it keeps the focus
    expect(screen.getByTestId('scan-retry').getAttribute('aria-busy')).toBe('true')
    await press('scan-retry')
    expect(asked()).toEqual([A, A])
    await pass(300)
    expect(screen.getByTestId('scan-checking').textContent).toBe('Проверяем…')
    await pass(3_700)
    expect(screen.getByTestId('scan-checking').textContent).toBe('Сервер отвечает медленно…')

    await come(answer({ result: 'already_used', seconds_since_redeemed: 20 }))
    expect(screen.getByTestId('scan-result-given-by-you').textContent).toContain('Уже выдано тобой в 11:04')
    expect(screen.queryByTestId('scan-timeout-sheet')).toBeNull()
  })

  it('the connection is red until the next answer', async () => {
    fake.redeem.mockResolvedValueOnce(answer({}, 420)).mockResolvedValueOnce({ kind: 'timeout' })
    await open()
    await allow()
    await scan(urlOf(A))
    await press('scan-result-button')
    expect(region().textContent).toContain('Связь хорошая: 420 мс')
    await scan(urlOf(B))
    expect(region().textContent).toContain('420 мсНет ответа от сервера')
  })

  it('leaving the page gives the question up', async () => {
    const come = later()
    const { unmount } = await open()
    await scan(urlOf(A))
    const { signal } = fake.redeem.mock.calls[0]![2] as { signal: AbortSignal }
    expect(signal.aborted).toBe(false)
    unmount()
    expect(signal.aborted).toBe(true)
    await come({ kind: 'timeout' })
  })

  it('a session that has ended: the way to sign in, and back to this campaign', async () => {
    fake.redeem.mockResolvedValueOnce({ kind: 'signedOut' })
    await open()
    await scan(urlOf(A))
    const sheet = screen.getByTestId('scan-signed-out-sheet') as HTMLDialogElement
    expect(sheet.open).toBe(true)
    expect(within(sheet).getByRole('link', { name: 'Войти' }).getAttribute('href')).toBe(
      '/login?next=%2Fscan%3Fc%3Dbinom',
    )
    fireEvent(sheet, new Event('cancel', { cancelable: true }))
    expect(sheet.open).toBe(true)
    // and nobody asks for the numbers without a session
    const before = calls('campaign_live_stats').length
    await pass(3 * COORDINATOR_POLL_MS)
    expect(calls('campaign_live_stats')).toHaveLength(before)
  })
})

describe('without network (P6-S15)', () => {
  it('a sheet makes room for the pause and comes back', async () => {
    await open()
    await allow()
    await press('scan-manual-open')
    fireEvent.change(screen.getByTestId('scan-manual-input'), { target: { value: '7K2F' } })
    await setOnline(false)
    await pass(300)
    expect(isOpen('scan-manual-sheet')).toBe(false)
    await setOnline(true)
    expect(isOpen('scan-manual-sheet')).toBe(true)
    expect(screen.getByTestId('scan-manual-input')).toHaveProperty('value', '7K2F')
  })

  it('nothing is asked and nothing is kept for later', async () => {
    await open()
    await setOnline(false)
    const before = fake.rpc.mock.calls.length
    await scan(urlOf(A))
    await pass(60_000)
    expect(asked()).toEqual([])
    expect(fake.rpc.mock.calls).toHaveLength(before)
    await setOnline(true)
    await pass(1_000)
    expect(asked()).toEqual([])
  })
})

describe('a typed code (P6-S16)', () => {
  it('goes the same way and turns the letters nobody can tell apart into digits', async () => {
    await open()
    expect(screen.getByText('8 символов под QR-кодом, например 7K2F-9QX3')).toBeTruthy()
    await type('7k2f-9qxo')
    expect(asked()).toEqual(['7K2F9QX0'])
    expect(screen.getByTestId('scan-result-valid')).toBeTruthy()
    expect(screen.queryByTestId('scan-manual-sheet')).toBeNull() // gone at once, not sliding over the green
    await press('scan-result-button')
    expect(isOpen('scan-manual-sheet')).toBe(false)
    await press('scan-manual-open')
    expect(screen.getByTestId('scan-manual-input')).toHaveProperty('value', '')
  })

  it('that is not found is still there to be corrected', async () => {
    fake.redeem.mockResolvedValue(answer({ result: 'invalid', reason: 'unknown_code' }))
    await open()
    await type('7K2F9QX3')
    expect(screen.getByTestId('scan-result-unknown')).toBeTruthy()
    await press('scan-result-button')
    await press('scan-manual-open')
    expect(screen.getByTestId('scan-manual-input')).toHaveProperty('value', '7K2F-9QX3')
    fireEvent.submit(screen.getByTestId('scan-manual-input').closest('form')!)
    await pass(0)
    expect(asked()).toEqual(['7K2F9QX3', '7K2F9QX3']) // a press is a press, also within four seconds
  })

  it('too short: the field says so and nobody is asked', async () => {
    await open()
    await type('7K2F-9Q')
    expect(asked()).toEqual([])
    const input = screen.getByTestId('scan-manual-input')
    expect(input.getAttribute('aria-invalid')).toBe('true')
    expect(screen.getByText('В коде 8 символов. Проверь, все ли введены.')).toBeTruthy()
    expect(document.activeElement).toBe(input)
    fireEvent.change(input, { target: { value: '7K2F-9QX' } })
    expect(input.getAttribute('aria-invalid')).not.toBe('true')
  })

  it('holds the sheet while it is asked about', async () => {
    const come = later()
    await open()
    await type('7K2F9QX3')
    const sheet = screen.getByTestId('scan-manual-sheet') as HTMLDialogElement
    fireEvent(sheet, new Event('cancel', { cancelable: true }))
    expect(sheet.open).toBe(true)
    expect(within(sheet).getByRole('button', { name: 'Отмена' })).toHaveProperty('disabled', true)
    fireEvent.submit(screen.getByTestId('scan-manual-input').closest('form')!)
    await pass(300)
    expect(within(sheet).getByTestId('scan-checking').textContent).toBe('Проверяем…')
    expect(asked()).toHaveLength(1)
    await come({ kind: 'timeout' })
    expect(isOpen('scan-timeout-sheet')).toBe(true)
  })
})

describe('what is reported', () => {
  it('once for a result: how long it took from the code to the colour, and what came of it', async () => {
    const come = later()
    await open()
    await scan(urlOf(A))
    await pass(640)
    await come(answer({ scan_ref: 77 }))
    expect(calls('report_scan_latency')).toEqual([{ p_scan_ref: 77, p_ms: 640 }])
    expect(fake.track.mock.calls).toEqual([[{ result: 'redeemed', redeemedByMe: true, latencyMs: 640 }]])
    await pass(1_000)
    expect(calls('report_scan_latency')).toHaveLength(1)
  })

  it('never more than the longest time that counts, and never what stands on the coupon', async () => {
    const come = later()
    await open()
    await scan(urlOf(A))
    await pass(LATENCY_MAX_MS + 5_000)
    await come(answer())
    expect(calls('report_scan_latency')).toEqual([{ p_scan_ref: 1, p_ms: LATENCY_MAX_MS }])
    const sent = JSON.stringify([calls('report_scan_latency'), fake.track.mock.calls])
    for (const secret of [A, 'Аружан', 'Тимур']) expect(sent).not.toContain(secret)
  })

  it('a report that fails is nobody’s problem', async () => {
    fake.track.mockRejectedValueOnce(new Error('offline'))
    fake.rpc.mockImplementation((name: string) =>
      name === 'report_scan_latency' ? Promise.reject(new Error('offline')) : { data: stats },
    )
    await open()
    await scan(urlOf(A))
    expect(screen.getByTestId('scan-result-valid')).toBeTruthy()
  })
})

describe('the numbers and «Моя смена» (P6-S17)', () => {
  const counters = () => screen.getByTestId('scan-counters').textContent
  const HANDED_OUT = '2026-12-28T06:05:00.000Z'

  it('come every ten seconds; what I hand out counts at once and only once', async () => {
    await open()
    await allow()
    expect(counters()).toBe('Выдано: 132 · ты: 41')
    expect(calls('campaign_live_stats')[0]).toEqual({ p_campaign_id: BUFFET.id })

    fake.redeem.mockResolvedValueOnce(answer({ redeemed_at: HANDED_OUT }))
    await scan(urlOf(A))
    expect(counters()).toBe('Выдано: 132 · ты: 42')
    await press('scan-result-button')
    fake.redeem.mockResolvedValueOnce(
      answer({ redeemed_at: HANDED_OUT, result: 'already_used', seconds_since_redeemed: 9 }),
    )
    await type('7K2F9QX3') // the same coupon again
    expect(counters()).toBe('Выдано: 132 · ты: 42')

    stats = { ...STATS, issued: 140, my_redeemed: 42, redeemed: 95, server_time: '2026-12-28T06:05:01.000Z' }
    await pass(COORDINATOR_POLL_MS)
    expect(counters()).toBe('Выдано: 140 · ты: 42')
  })

  it.each([
    ['of another campaign', { campaign_id: FAIR.id }],
    ['for testing after the campaign went live', { is_test: true }],
    ['that somebody else handed out', { result: 'already_used', redeemed_by_me: false }],
  ] as const)('do not count a coupon %s', async (_, over) => {
    fake.redeem.mockResolvedValueOnce(answer({ redeemed_at: HANDED_OUT, ...over }))
    await open()
    await allow()
    await scan(urlOf(A))
    expect(counters()).toBe('Выдано: 132 · ты: 41')
  })

  it('stay when the database gives none any more', async () => {
    await open()
    await allow()
    stats = null
    await pass(COORDINATOR_POLL_MS)
    expect(counters()).toBe('Выдано: 132 · ты: 41')
  })

  it('the sheet has my number, the campaign, the team and the scans of this visit, but no holder', async () => {
    fake.redeem.mockResolvedValueOnce(answer({ redeemed_at: HANDED_OUT }))
    fake.redeem.mockResolvedValueOnce(answer({ result: 'already_used', redeemed_by_me: false }))
    await open()
    await allow()
    await scan(urlOf(A))
    await press('scan-result-button')
    await scan(urlOf(B))
    await press('scan-result-button')
    await scan('https://qadam.example/go/binom')
    await press('scan-result-button')

    const before = calls('campaign_live_stats').length
    await press('scan-shift-open')
    expect(calls('campaign_live_stats')).toHaveLength(before + 1) // fresh numbers
    const sheet = screen.getByTestId('scan-shift-sheet')
    expect(isOpen('scan-shift-sheet')).toBe(true)
    const numbers = within(sheet).getByTestId('scan-shift-numbers').textContent
    for (const words of ['42', 'погашено тобой', 'Погашено 91 из 132', 'Выдано купонов', 'Повторов отклонено'])
      expect(numbers).toContain(words)
    expect([...within(sheet).getByTestId('scan-shift-team').children].map((row) => row.textContent)).toEqual([
      'ТАТимур А.41',
      'ДКДана К.49',
    ])
    expect([...within(sheet).getByTestId('scan-shift-recent').children].map((row) => row.textContent)).toEqual([
      '11:04Не найден',
      '11:04Повтор',
      '11:04Погашен',
    ])
    expect(sheet.textContent).not.toContain('Аружан')
    await press('scan-shift-back')
    await pass(300)
    expect(isOpen('scan-shift-sheet')).toBe(false)
  })

  it('before the first scan and the first numbers the sheet says so', async () => {
    stats = null
    await open()
    await allow()
    expect(screen.queryByTestId('scan-counters')).toBeNull()
    await press('scan-shift-open')
    expect(screen.queryByTestId('scan-shift-numbers')).toBeNull()
    expect(screen.getByText('Пока нет сканов.')).toBeTruthy()
  })
})

describe('sound and the way back (docs/02 §7.26)', () => {
  const kept = () => JSON.parse(window.localStorage.getItem('qadam-pref:scan') ?? 'null')

  it('are kept on this phone; the sound is heard when it is switched on', async () => {
    await open()
    await allow()
    await press('scan-settings-open')
    expect(screen.getByRole('switch', { name: /Звук/ }).getAttribute('aria-checked')).toBe('false')
    await press('scan-sound')
    expect(fake.play.mock.calls).toEqual([['good', Infinity]])
    await press('scan-auto-return')
    expect(kept()).toEqual({ sound: true, autoReturn: false })
    await press('scan-sound')
    expect(fake.play).toHaveBeenCalledTimes(1)
    expect(kept()).toEqual({ sound: false, autoReturn: false })
  })

  it('without the way back green waits for the button', async () => {
    setScanPrefs({ autoReturn: false })
    await open()
    await scan(urlOf(A))
    await pass(60_000)
    expect(screen.getByTestId('scan-result-valid')).toBeTruthy()
  })

  it('with the sound on every result has its two notes, and a tap wakes the phone for them', async () => {
    await open()
    fireEvent.click(region())
    await scan(urlOf(A))
    expect([fake.wake.mock.calls.length, fake.play.mock.calls.length]).toEqual([0, 0])
    await press('scan-result-button')

    act(() => setScanPrefs({ sound: true }))
    fireEvent.click(region())
    expect(fake.wake).toHaveBeenCalledTimes(1)
    fake.redeem.mockResolvedValueOnce(answer({ result: 'invalid', reason: 'void' }))
    await scan(urlOf(B))
    expect(fake.play.mock.calls).toEqual([['bad']])
  })
})

it('leads to the marking of participants where the camera is not on yet, and from the settings afterwards', async () => {
  await open({ elsewhere: <a href="/scan?initiative=1">Отметить участников</a> })
  await allow()
  await press('scan-settings-open')
  expect(
    within(screen.getByTestId('scan-settings-sheet')).getByRole('link', { name: 'Отметить участников' }),
  ).toBeTruthy()
})
