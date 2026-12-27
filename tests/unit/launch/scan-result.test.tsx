import { act, fireEvent, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { ScanResult, type ScanResultProps } from '@/components/qr/scan-result'
import { AUTO_RETURN_MS } from '@/features/launch/config'
import { screenFor, type RedeemRow, type ScanReason } from '@/features/launch/scan-contract'
import { inIntl, renderWithIntl } from '../render'

const sound = vi.hoisted(() => vi.fn(async () => {}))
vi.mock('@/components/qr/scan-sound', () => ({ playScanSound: sound }))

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
  campaign_id: '7a0f6f0e-3c1b-4c53-9a6e-0a5c1f1d2e3f',
  is_test: false,
  scan_ref: 1,
  ...over,
})
const closed = (reason: ScanReason) => row({ result: 'campaign_closed', reason })
const refused = (reason: ScanReason) => row({ result: 'not_authorized', reason })

type Props = Partial<ScanResultProps>
const result = (answer: Pick<ScanResultProps, 'screen' | 'row'>, props: Props = {}) => (
  <ScanResult
    {...({
      prize: '1 позиция: выпечка + сок',
      startsAt: '2026-12-28T06:00:00.000Z',
      endsAt: '2026-12-28T10:30:00.000Z',
      now: '2026-12-28T06:10:00.000Z',
      onDone: () => {},
      ...answer,
      ...props,
    } as ScanResultProps)}
  />
)
/** As the scanner does it: the screen follows from the row */
const ofRow = (r: RedeemRow) => ({ screen: screenFor(r), row: r }) as Pick<ScanResultProps, 'screen' | 'row'>
const words = () => [...screen.getByRole('alert').querySelectorAll('h2, p')].map((el) => el.textContent)

let visibility: DocumentVisibilityState = 'visible'
const vibrate = vi.fn()

beforeEach(() => {
  vi.useFakeTimers()
  visibility = 'visible'
  vi.spyOn(document, 'visibilityState', 'get').mockImplementation(() => visibility)
  Object.defineProperty(navigator, 'vibrate', { configurable: true, value: vibrate })
  vibrate.mockReset()
  sound.mockClear()
})
afterEach(() => {
  vi.useRealTimers()
  vi.restoreAllMocks()
  Reflect.deleteProperty(navigator, 'vibrate')
})

type Case = [name: string, Pick<ScanResultProps, 'screen' | 'row'>, id: string, tone: string, words: string[]]
describe('ScanResult (docs/04 §4.8, §5.9; L4, L5)', () => {
  it.each<Case>([
    [
      'redeemed just now',
      ofRow(row()),
      'valid',
      'success',
      ['Купон действителен — выдать позицию', '1 позиция: выпечка + сок', '11:04 · Аружан, 9 класс'],
    ],
    [
      'my own repeat within a minute',
      ofRow(row({ result: 'already_used', seconds_since_redeemed: 59 })),
      'given-by-you',
      'success',
      ['Уже выдано тобой в 11:04', 'Позиция по этому купону — одна. Если ещё не выдана — выдай.', 'Аружан · 9 класс'],
    ],
    [
      'my own repeat after a minute',
      ofRow(row({ result: 'already_used', seconds_since_redeemed: 60 })),
      'used',
      'danger',
      [
        'Уже использован',
        'Погашен в 11:04 · Сканер: Тимур А.',
        'Позицию не выдавай. Если это ошибка — позови организатора.',
      ],
    ],
    [
      'used at another scanner a second ago',
      ofRow(row({ result: 'already_used', redeemed_by_me: false, seconds_since_redeemed: 1 })),
      'used',
      'danger',
      [
        'Уже использован',
        'Погашен в 11:04 · Сканер: Тимур А.',
        'Позицию не выдавай. Если это ошибка — позови организатора.',
      ],
    ],
    [
      'an unknown code',
      ofRow(row({ result: 'invalid', reason: 'unknown_code', redeemed_at: null })),
      'unknown',
      'danger',
      ['Код не найден', 'Это не купон Qadam. Попроси открыть купон: Qadam → Мой купон.'],
    ],
    [
      'the QR of the big screen',
      { screen: 'registrationQr', row: null },
      'registration-qr',
      'danger',
      ['Код не найден', 'Это QR регистрации, а не купон.'],
    ],
    [
      'a void coupon',
      ofRow(row({ result: 'invalid', reason: 'void' })),
      'void',
      'danger',
      ['Купон аннулирован', 'Позицию не выдавай. Отправь к организатору.'],
    ],
    ['after the end', ofRow(closed('ended')), 'closed', 'warning', ['Акция завершена', 'Купоны принимались до 15:30.']],
    [
      'before the start',
      ofRow(closed('not_started')),
      'closed',
      'warning',
      ['Акция ещё не началась', 'Приём купонов начнётся в 11:00.'],
    ],
    [
      'stopped by the organiser',
      ofRow(closed('stopped')),
      'closed',
      'warning',
      ['Акция завершена', 'Организатор остановил акцию.'],
    ],
    [
      'without a grant',
      ofRow(refused('no_grant')),
      'no-access',
      'warning',
      ['Нет доступа к сканеру', 'Твой статус координатора не активен для этой акции. Обратись к организатору.'],
    ],
    [
      'a coupon of another campaign',
      ofRow(refused('wrong_campaign')),
      'no-access',
      'warning',
      ['Нет доступа к сканеру', 'Это купон другой акции.'],
    ],
    [
      'the own coupon',
      ofRow(refused('self_redeem')),
      'no-access',
      'warning',
      ['Нет доступа к сканеру', 'Свой купон погасить нельзя — попроси другого волонтёра.'],
    ],
    [
      'too many scans',
      { screen: 'slowDown', row: null },
      'slow-down',
      'warning',
      ['Слишком много проверок', 'Подожди минуту и продолжай.'],
    ],
  ])('%s', (_, answer, id, tone, expected) => {
    renderWithIntl(result(answer))
    const alert = screen.getByRole('alert')
    expect(alert.dataset.testid).toBe(`scan-result-${id}`)
    expect(alert.dataset.surface).toBe(tone)
    expect(alert.classList.contains(`bg-${tone}`)).toBe(true)
    expect(alert.querySelector('svg')).toBeTruthy() // never the colour alone
    expect(words()).toEqual(expected)
    // whose coupon it is stands on green only
    expect(alert.textContent!.includes('Аружан')).toBe(tone === 'success')
    expect(vibrate.mock.calls).toEqual(tone === 'success' ? [[60]] : [[[80, 60, 80]]])
  })

  it('is green only when the row says so, whatever the caller thinks', () => {
    const used = row({ result: 'already_used', redeemed_by_me: false })
    renderWithIntl(result({ screen: 'valid', row: used }, { autoReturn: true }))
    expect(screen.getByRole('alert').dataset.testid).toBe('scan-result-used')
    expect(screen.queryByText(/Аружан/)).toBeNull()
  })

  it('does not leave a hole where something is not known', () => {
    renderWithIntl(result(ofRow(row({ holder_grade: null }))))
    expect(words()[2]).toBe('11:04 · Аружан')
    renderWithIntl(
      result({ screen: 'used', row: { redeemed_by_name: null, redeemed_at: '2026-12-28T06:04:12.000Z' } as RedeemRow }),
    )
    expect(screen.getByTestId('scan-result-used').querySelectorAll('p')[0]!.textContent).toBe('Погашен в 11:04')
    renderWithIntl(result(ofRow(closed('ended')), { endsAt: null }))
    expect(screen.getByTestId('scan-result-closed').querySelectorAll('p')).toHaveLength(0)
  })

  it('says that a coupon is one for testing', () => {
    renderWithIntl(result(ofRow(row({ is_test: true }))))
    expect(screen.getByTestId('scan-test-pill').textContent).toBe('ТЕСТ')
  })
})

describe('the way back to the camera', () => {
  const button = () => screen.getByTestId('scan-result-button')
  const pass = (ms: number) => act(() => vi.advanceTimersByTime(ms))
  const show = (state: DocumentVisibilityState) =>
    act(() => {
      visibility = state
      document.dispatchEvent(new Event('visibilitychange'))
    })

  it('green goes back by itself after 2.5 seconds, once', () => {
    const onDone = vi.fn()
    renderWithIntl(result(ofRow(row()), { autoReturn: true, onDone }))
    pass(AUTO_RETURN_MS - 1)
    expect(onDone).not.toHaveBeenCalled()
    pass(1)
    expect(onDone).toHaveBeenCalledTimes(1)
    fireEvent.click(button())
    pass(10_000)
    expect(onDone).toHaveBeenCalledTimes(1)
  })

  it('a press is quicker than the clock, and only one of the two counts', () => {
    const onDone = vi.fn()
    renderWithIntl(result(ofRow(row()), { autoReturn: true, onDone }))
    pass(1_000)
    fireEvent.click(button())
    fireEvent.click(button())
    pass(10_000)
    expect(onDone).toHaveBeenCalledTimes(1)
  })

  it('calls the function of the last render', () => {
    const [first, last] = [vi.fn(), vi.fn()]
    const answer = ofRow(row())
    const { rerender } = renderWithIntl(result(answer, { autoReturn: true, onDone: first }))
    pass(1_000)
    rerender(inIntl(result(answer, { autoReturn: true, onDone: last })))
    pass(1_500)
    expect([first.mock.calls.length, last.mock.calls.length]).toEqual([0, 1])
    expect(vibrate).toHaveBeenCalledTimes(1)
  })

  it('a phone that goes dark shows the green again for the whole time', () => {
    const onDone = vi.fn()
    renderWithIntl(result(ofRow(row()), { autoReturn: true, onDone }))
    pass(2_000)
    show('hidden')
    pass(60_000)
    expect(onDone).not.toHaveBeenCalled()
    show('visible')
    pass(AUTO_RETURN_MS - 1)
    expect(onDone).not.toHaveBeenCalled()
    pass(1)
    expect(onDone).toHaveBeenCalledTimes(1)
  })

  it.each<[string, Pick<ScanResultProps, 'screen' | 'row'>]>([
    ['given by you', ofRow(row({ result: 'already_used', seconds_since_redeemed: 5 }))],
    ['used', ofRow(row({ result: 'already_used', redeemed_by_me: false }))],
    ['too many scans', { screen: 'slowDown', row: null }],
  ])('«%s» waits for the volunteer', (_, answer) => {
    const onDone = vi.fn()
    renderWithIntl(result(answer, { autoReturn: true, onDone }))
    pass(60_000)
    expect(onDone).not.toHaveBeenCalled()
    fireEvent.click(button())
    expect(onDone).toHaveBeenCalledTimes(1)
  })

  it('without the setting green waits too', () => {
    const onDone = vi.fn()
    renderWithIntl(result(ofRow(row()), { onDone }))
    pass(60_000)
    expect(onDone).not.toHaveBeenCalled()
  })

  it('the button has the focus and is described by the headline', () => {
    renderWithIntl(result(ofRow(row())))
    expect(document.activeElement).toBe(button())
    expect(button().textContent).toBe('Сканировать дальше')
    expect(document.getElementById(button().getAttribute('aria-describedby')!)!.textContent).toBe(
      'Купон действителен — выдать позицию',
    )
  })

  it('leads home whoever has no grant any more, and nobody else', () => {
    const { unmount } = renderWithIntl(result(ofRow(refused('no_grant')), { homeHref: '/home' }))
    expect(button().getAttribute('href')).toBe('/home')
    expect(button().textContent).toBe('На главную')
    unmount()
    renderWithIntl(result(ofRow(refused('self_redeem')), { homeHref: '/home' }))
    expect(button().tagName).toBe('BUTTON')
    expect(button().textContent).toBe('Понятно')
  })
})

it('what is of another day names the day as well', () => {
  const tomorrow = { now: '2026-12-29T03:00:00.000Z' }
  const said = (answer: ReturnType<typeof ofRow>, props: Props) => {
    const { unmount } = renderWithIntl(result(answer, props))
    const text = screen.getByRole('alert').textContent
    unmount()
    return text
  }
  expect(said(ofRow(row({ result: 'already_used', redeemed_by_me: false })), tomorrow)).toMatch(
    /Погашен 28\.12 в \d\d:\d\d · /,
  )
  expect(said(ofRow(closed('ended')), tomorrow)).toContain('Купоны принимались до 28.12, 15:30.')
  expect(said(ofRow(closed('not_started')), { now: '2026-12-27T18:59:00.000Z' })).toContain(
    'Приём купонов начнётся 28.12 в 11:00.',
  )
  // 27 December 19:00 UTC is already the 28th in Almaty, whatever the phone thinks
  expect(said(ofRow(closed('not_started')), { now: '2026-12-27T19:00:00.000Z' })).toContain(
    'Приём купонов начнётся в 11:00.',
  )
})

it('neither shakes nor sounds before anybody has touched the page: a browser refuses that', () => {
  const touched = { hasBeenActive: false }
  Object.defineProperty(navigator, 'userActivation', { configurable: true, value: touched })
  renderWithIntl(result(ofRow(row()), { sound: true })).unmount()
  expect([vibrate.mock.calls.length, sound.mock.calls.length]).toEqual([0, 0])
  touched.hasBeenActive = true
  renderWithIntl(result(ofRow(row()), { sound: true }))
  expect([vibrate.mock.calls.length, sound.mock.calls.length]).toEqual([1, 1])
  Reflect.deleteProperty(navigator, 'userActivation')
})

it('sounds only for who has asked for it', () => {
  const { unmount } = renderWithIntl(result(ofRow(row())))
  expect(sound).not.toHaveBeenCalled()
  unmount()
  renderWithIntl(result(ofRow(row()), { sound: true })).unmount()
  renderWithIntl(result({ screen: 'unknown', row: null }, { sound: true }))
  expect(sound.mock.calls).toEqual([['good'], ['bad']])
})
