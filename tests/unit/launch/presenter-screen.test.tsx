import { act, fireEvent, render, screen } from '@testing-library/react'
import { createTranslator } from 'next-intl'
import type { ReactElement } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { PresenterWords } from '@/features/launch/components/admin/presenter-words'
import { PRESENTER_POLL_MS, STALE_AFTER_MS, TOAST_FOR_MS } from '@/features/launch/config'
import type { LiveStats, Presenter } from '@/features/launch/types'
import type { Locale } from '@/i18n/locales'
import en from '../../../messages/en.json'
import kk from '../../../messages/kk.json'
import ru from '../../../messages/ru.json'
import { inIntl } from '../render'
import { live, NOW, presenter } from './admin-samples'

// The projector and the poster (P6-S6, docs/04 §4.1): numbers and no person, hours without a hand on it.
const all = { ru, kk, en }
type CampaignState = Presenter['state']
vi.mock('next-intl/server', () => ({
  getTranslations: async ({ locale, namespace }: { locale: Locale; namespace: never }) =>
    createTranslator({ locale, messages: all[locale], namespace }),
}))
const fake = vi.hoisted(() => ({ rpc: vi.fn(), words: vi.fn(), wake: vi.fn() }))
vi.mock('@/lib/supabase/client', () => ({
  createClient: () => ({ rpc: (...args: unknown[]) => ({ abortSignal: () => fake.rpc(...args) }) }),
}))
vi.mock('@/features/launch/presenter-actions', () => ({ readPresenterWords: fake.words }))
vi.mock('@/lib/use-wake-lock', () => ({ useWakeLock: fake.wake }))
vi.mock('@/components/shell/language-switcher', () => ({ LanguageSwitcher: () => <button data-testid="language" /> }))

const { presenterWords } = await import('@/features/launch/components/admin/presenter-words')
const { PresenterScreen } = await import('@/features/launch/components/admin/presenter-screen')
const { Poster } = await import('@/features/launch/components/admin/poster')

const pass = (ms: number) => act(() => vi.advanceTimersByTimeAsync(ms))
let seconds = 0
/** What the next questions are answered with; the answer of an admin holds the coordinators' names too */
const answers = (over: Partial<LiveStats> = {}) => {
  const stats = live({ mode: 'live', server_time: new Date(Date.parse(NOW) + ++seconds * 1000).toISOString(), ...over })
  fake.rpc.mockImplementation(async () => ({ data: stats }))
}
const nextAnswer = async (over: Partial<LiveStats>) => {
  answers(over)
  await pass(PRESENTER_POLL_MS)
}
const text = (testId: string) => screen.getByTestId(testId).textContent!.replaceAll('\u00a0', ' ')
const has = (testId: string) => screen.queryByTestId(testId) !== null
const state = () => screen.getByTestId('presenter-state').dataset.state
const key = async (code: string, over: object = {}) => {
  fireEvent.keyDown(window, { code, ...over })
  await pass(0)
}
const inState = (is: CampaignState, over: Partial<Presenter> = {}) =>
  presenter({ state: is, stats: { ...presenter().stats!, state: is }, ...over })
const show = async (ui: ReactElement) => {
  const view = render(inIntl(ui))
  await pass(0)
  return view
}
const open = async (what: Presenter = presenter(), words?: PresenterWords) => {
  answers({ state: what.state, mode: what.isTest ? 'test' : 'live' })
  return show(<PresenterScreen presenter={what} words={words ?? (await presenterWords(what, 'ru'))} />)
}

beforeEach(() => {
  vi.useFakeTimers({ now: new Date(NOW) })
  seconds = 0
  for (const one of Object.values(fake)) one.mockReset()
  fake.words.mockResolvedValue(null)
})
afterEach(() => {
  vi.useRealTimers()
  vi.restoreAllMocks()
})

describe('what the hall reads', () => {
  it('the QR, the address to type, three numbers, and nobody’s name', async () => {
    await open()
    expect(screen.getByTestId('presenter-qr').querySelector('svg')).toBeTruthy()
    expect(text('presenter-address')).toBe('qadam.example/go/binom')
    expect(text('presenter-counter-registered')).toContain('120')
    expect(text('presenter-counter-issued')).toContain('132')
    expect(text('presenter-counter-redeemed')).toContain('90')
    expect(text('presenter-screen')).toContain('168') // how many are left
    expect(text('presenter-mode')).toBe(ru.launch.screen.live)
    expect(document.body.innerHTML).not.toContain('Тимур') // in the answer, never on the page
    expect(fake.wake).toHaveBeenCalledWith(true)
  })

  it.each<[CampaignState, string, string]>([
    ['open', 'Наведи камеру', 'Камераны'],
    ['not_started', '09:00', '09:00'],
    ['paused', ru.launch.screen.paused, kk.launch.screen.paused],
    ['out_of_stock', ru.launch.screen.outOfStock, kk.launch.screen.outOfStock],
    ['issuing_ended', ru.launch.screen.issuingEnded, kk.launch.screen.issuingEnded],
    ['stopped', ru.launch.screen.stopped, kk.launch.screen.stopped],
  ])('%s: the headline in both languages of the school', async (is, russian, kazakh) => {
    await open(inState(is))
    expect(state()).toBe(is)
    expect(text('presenter-state')).toContain(russian)
    expect(document.querySelector('[lang="kk"]')!.textContent!.replaceAll('\u00a0', ' ')).toContain(kazakh)
    // whoever photographs it from the last row must not end on a closed page
    expect(has('presenter-qr')).toBe(is !== 'stopped')
  })

  it('a draft has no QR: nobody could open its address', async () => {
    await open(inState('not_found'))
    expect(has('presenter-qr')).toBe(false)
    expect(text('presenter-state')).toBe(ru.launch.admin.statusDraft)
    expect(text('presenter-screen')).toContain(ru.launch.admin.probeDraft)
  })

  it('test mode stands on every screen, in the full one too', async () => {
    await open(presenter({ isTest: true }))
    expect(text('presenter-mode')).toBe(ru.launch.screen.test)
    await key('KeyQ')
    expect(text('presenter-mode')).toBe(ru.launch.screen.test)
  })

  it('without a limit and without numbers it still stands', async () => {
    const view = await open(presenter({ stats: { ...presenter().stats!, max: null, remaining: null } }))
    expect(screen.getAllByRole('progressbar')).toHaveLength(1) // until the first answer brought a limit
    view.unmount()
    fake.rpc.mockResolvedValue({ data: null })
    await show(
      <PresenterScreen presenter={presenter({ stats: null })} words={await presenterWords(presenter(), 'ru')} />,
    )
    expect(text('presenter-counter-issued')).toContain('—')
    expect(has('presenter-qr')).toBe(true)
  })
})

describe('while it stands', () => {
  it('counts every two seconds, and changes with the campaign', async () => {
    await open()
    await nextAnswer({ issued: 133, remaining: 167 })
    expect(text('presenter-counter-issued')).toContain('133')
    await nextAnswer({ state: 'out_of_stock', issued: 300, remaining: 0 })
    expect(state()).toBe('out_of_stock')
    await nextAnswer({ state: 'stopped', status: 'closed' })
    expect(state()).toBe('stopped')
    await nextAnswer({ state: 'open' })
    expect(state()).toBe('open')
  })

  it('without a network: a notice after ten seconds, the QR and the last numbers stay, and it goes by itself', async () => {
    await open()
    fake.rpc.mockRejectedValue(new TypeError('Failed to fetch'))
    await pass(STALE_AFTER_MS)
    expect(text('presenter-stale')).toBe(ru.launch.screen.stale)
    expect(has('presenter-qr')).toBe(true)
    expect(text('presenter-counter-issued')).toContain('132')
    await nextAnswer({})
    expect(has('presenter-stale')).toBe(false)
  })

  it('a start that somebody moves is read again: with a change of the state, and every minute', async () => {
    const before = inState('not_started')
    await open(before)
    fake.words.mockClear()
    fake.words.mockResolvedValue(await presenterWords({ ...before, opensAt: '10:30' }, 'ru'))
    await pass(60_000)
    expect(fake.words).toHaveBeenCalledWith('binom')
    expect(text('presenter-state')).toContain('10:30')
    fake.words.mockClear()
    await nextAnswer({ state: 'open' })
    expect(fake.words).toHaveBeenCalledTimes(1)
  })

  it('the start is moved while the words are on their way: they are asked for once more', async () => {
    let answer!: (words: PresenterWords) => void
    fake.words.mockImplementationOnce(() => new Promise((resolve) => (answer = resolve)))
    await open()
    const later = inState('not_started')
    fake.words.mockResolvedValue(await presenterWords({ ...later, opensAt: '12:18' }, 'ru'))
    await nextAnswer({ state: 'not_started' })
    expect(fake.words).toHaveBeenCalledTimes(1)
    await act(async () => answer(await presenterWords({ ...later, opensAt: '09:18' }, 'ru')))
    await pass(0)
    expect(text('presenter-state')).toContain('12:18')
    await pass(PRESENTER_POLL_MS)
    expect(fake.words).toHaveBeenCalledTimes(2)
  })

  it('signed out, or an answer that fails: the words stay as they are', async () => {
    await open(inState('not_started'))
    await pass(60_000) // null
    fake.words.mockRejectedValue(new Error('no network'))
    await pass(60_000)
    expect(text('presenter-state')).toContain('09:00')
  })
})

describe('«+1 погашен»', () => {
  const toasts = () =>
    screen.queryAllByTestId(/^presenter-toast-/).map((one) => one.dataset.testid!.replace('presenter-toast-', ''))

  it('for two seconds, with nobody’s name', async () => {
    await open()
    await nextAnswer({ redeemed: 91 })
    expect(toasts()).toEqual(['redeemed'])
    expect(text('presenter-toast-redeemed')).toBe(ru.launch.screen.toastRedeemed)
    await pass(TOAST_FOR_MS)
    expect(toasts()).toEqual([])
  })

  it('at most three, and coupons that were given out before repeats that were blocked', async () => {
    await open()
    await nextAnswer({ redeemed: 92, blocked_repeats: 10 })
    expect(toasts()).toEqual(['blocked', 'redeemed', 'redeemed'])
    await nextAnswer({ redeemed: 192, blocked_repeats: 10 })
    expect(toasts()).toHaveLength(3)
  })

  it('over the last line and not on it: until when and where stays readable', async () => {
    await open()
    await nextAnswer({ redeemed: 91 })
    const list = screen.getByTestId('presenter-toast-redeemed').closest('ul')!
    expect(list.className.split(' ')).toEqual(expect.arrayContaining(['absolute', 'bottom-full']))
    expect(list.nextElementSibling!.textContent).toMatch(/^Купоны действуют до/)
  })

  it('numbers that were set back are no news, nor is the first answer or another mode', async () => {
    await open()
    expect(toasts()).toEqual([])
    await nextAnswer({ redeemed: 0, blocked_repeats: 0 })
    expect(toasts()).toEqual([])
    await nextAnswer({ redeemed: 5, mode: 'test' })
    expect(toasts()).toEqual([])
  })
})

describe('the keys, whatever language the keyboard writes', () => {
  it('Q: only the QR, with its state', async () => {
    await open()
    await key('KeyQ', { key: 'й' })
    expect(has('presenter-counter-issued')).toBe(false)
    expect(text('presenter-state')).toBe(ru.launch.screen.cameraHint)
    await nextAnswer({ state: 'paused' })
    expect(text('presenter-state')).toBe(ru.launch.screen.paused) // a photo of it leads to the same words
    await key('KeyQ')
    expect(has('presenter-counter-issued')).toBe(true)
  })

  it('C: without numbers; F: the whole screen; with Ctrl they belong to the browser', async () => {
    const full = vi.fn(async () => {})
    Object.assign(document.documentElement, { requestFullscreen: full })
    await open()
    await key('KeyC')
    expect(has('presenter-counter-issued')).toBe(false)
    expect(has('presenter-qr')).toBe(true)
    await key('KeyC', { ctrlKey: true })
    await key('KeyC', { repeat: true })
    expect(has('presenter-counter-issued')).toBe(false)
    await key('KeyC')
    expect(has('presenter-counter-issued')).toBe(true)
    await key('KeyF')
    expect(full).toHaveBeenCalledTimes(1)
    full.mockRejectedValue(new Error('not allowed')) // an iPhone
    await key('KeyF')
    expect(has('presenter-qr')).toBe(true)
  })

  it('the arrow leaves the picture after four seconds, and comes back with the mouse', async () => {
    await open()
    const hidden = () => screen.getByTestId('presenter-screen').classList.contains('cursor-none')
    expect(hidden()).toBe(false)
    await pass(4_000)
    expect(hidden()).toBe(true)
    fireEvent.pointerMove(window)
    expect(hidden()).toBe(false)
    await pass(4_000)
    expect(hidden()).toBe(true)
  })
})

describe('the words of the screen', () => {
  it('no line begins with a dash or ends with a word of one letter', async () => {
    const { headline, sub } = await presenterWords(presenter({ opensAt: '09:00' }), 'ru')
    for (const words of [...Object.values(headline), ...Object.values(sub)]) {
      expect(words).not.toMatch(/ [—·]/)
      expect(words).not.toMatch(/(^| )\p{L} /u)
    }
  })

  it.each([
    ['ru', 'kk'],
    ['kk', 'ru'],
    ['en', 'ru'],
  ] as const)('%s stands with %s', async (locale, second) => {
    expect((await presenterWords(presenter(), locale)).second.locale).toBe(second)
  })

  it('on another day the date stands there too, on the poster always', async () => {
    const plain = (words: string) => words.replaceAll('\u00a0', ' ')
    const today = await presenterWords(presenter(), 'ru')
    expect(plain(today.headline.not_started)).toBe('Купоны откроются в 09:00')
    expect(plain(today.footer)).toBe('Купоны действуют до 15:30 · Буфет, 1 этаж')
    expect(plain(today.footerOnPaper)).toBe('Купоны действуют до 28.12, 15:30 · Буфет, 1 этаж')
    const before = presenter({ opensOn: '29.12', redeemUntil: '29.12, 15:30' })
    const [inRussian, inEnglish] = [await presenterWords(before, 'ru'), await presenterWords(before, 'en')]
    expect(plain(inRussian.headline.not_started)).toBe('Купоны откроются 29.12 в 09:00')
    expect(plain(inRussian.second.headline.not_started)).toBe('Купондар ашылатын уақыт: 29.12, 09:00')
    expect(plain(inEnglish.headline.not_started)).toBe('Coupons open on 29.12 at 09:00')
    expect(inRussian.footer).toContain('29.12, 15:30')
  })

  it('without a time there is a dash', async () => {
    const { headline, footer } = await presenterWords(presenter({ opensAt: '', redeemUntil: '' }), 'ru')
    expect([headline.not_started, footer].join()).not.toMatch(/null|undefined|в\s*$|до\s*·/)
    expect(headline.not_started).toContain('—')
    expect(footer).toContain('—')
  })

  it('until when and where, also without a place', async () => {
    const none = { ru: '', kk: '', en: '' }
    expect((await presenterWords(presenter(), 'ru')).footer).toContain('15:30')
    expect((await presenterWords(presenter(), 'ru')).footer).toContain('Буфет, 1 этаж')
    const without = (await presenterWords(presenter({ place: none }), 'ru')).footer
    expect(without).toContain('15:30')
    expect(without).not.toMatch(/·\s*$/)
  })
})

describe('the poster', () => {
  it('has the QR of the poster, both languages, the address and a button that is not printed', async () => {
    const print = vi.spyOn(window, 'print').mockImplementation(() => {})
    await show(<Poster presenter={presenter()} words={await presenterWords(presenter(), 'ru')} />)
    expect(screen.getByTestId('poster-qr').querySelector('svg[data-poster]')).toBeTruthy()
    expect(text('campaign-poster')).toContain('Наведи камеру')
    expect(document.querySelector('[lang="kk"]')!.textContent).toContain('Камераны')
    expect(text('campaign-poster')).toContain('qadam.example/go/binom')
    expect(text('campaign-poster')).toContain('до 28.12, 15:30') // it hangs there before the day
    expect(screen.getByTestId('poster-print').classList.contains('print:hidden')).toBe(true)
    fireEvent.click(screen.getByTestId('poster-print'))
    expect(print).toHaveBeenCalledTimes(1)
    expect(fake.rpc).not.toHaveBeenCalled() // paper does not count
  })
})
