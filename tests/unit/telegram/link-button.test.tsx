// «Связать Telegram» (P7-S7): the link, the wait for «Start» in the bot, and what is said when it does not work.
import { act, fireEvent, screen, within } from '@testing-library/react'
import { createTranslator } from 'next-intl'
import { useState } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { Toaster, ToastProvider } from '@/components/ui/toast'
import type { ActionResult } from '@/lib/errors'
import ru from '../../../messages/ru.json'
import { textOf } from '../p3/text-of'
import { renderWithIntl } from '../render'

type Start = ActionResult<{ url: string; qrSvg: string; expiresAt: string }>
const startTelegramLink = vi.fn<() => Promise<Start>>()
const checkTelegramLink = vi.fn<() => Promise<ActionResult<{ username: string | null } | null>>>()
vi.mock('@/features/telegram/actions', () => ({ startTelegramLink, checkTelegramLink }))
vi.mock('next/navigation', () => ({ unstable_rethrow: () => {} }))
const online = { value: true }
vi.mock('@/components/pwa/use-online', () => ({ useOnline: () => online.value }))

const { TelegramLinkButton } = await import('@/features/telegram/components/telegram-link-button')
const { TelegramPromo } = await import('@/features/telegram/components/telegram-promo')

const t = createTranslator({ locale: 'ru', messages: ru, namespace: 'settings.telegram' })
const STUDENT = { role: 'student' }
const url = (token: string) => `https://t.me/qadam_e2e_bot?start=${token.repeat(32)}`
const link = (token = 'a') => ({
  ok: true as const,
  data: { url: url(token), qrSvg: `<svg data-token="${token}"></svg>`, expiresAt: '' },
})
const TEN_MINUTES = 10 * 60_000

/** A phone: the pointer is a finger, and the browser still counts the tap when the link arrives */
const opened = vi.fn()
let finger = false
let tapCounts = true

beforeEach(() => {
  vi.useFakeTimers()
  vi.clearAllMocks()
  online.value = true
  finger = false
  tapCounts = true
  startTelegramLink.mockResolvedValue(link())
  checkTelegramLink.mockResolvedValue({ ok: true, data: null })
  vi.stubGlobal('open', opened)
  vi.spyOn(window, 'matchMedia').mockImplementation(
    (media) =>
      ({
        matches: finger && media === '(pointer: coarse)',
        media,
        addEventListener() {},
        removeEventListener() {},
      }) as unknown as MediaQueryList,
  )
  Object.defineProperty(navigator, 'userActivation', { configurable: true, get: () => ({ isActive: tapCounts }) })
})
afterEach(() => {
  vi.useRealTimers()
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
  Reflect.deleteProperty(navigator, 'userActivation')
})

const pass = (ms: number) => act(() => vi.advanceTimersByTimeAsync(ms))
const show = (ui = <TelegramLinkButton role="student" />) =>
  renderWithIntl(
    <ToastProvider>
      {ui}
      <Toaster />
    </ToastProvider>,
  )
const button = () => screen.getByTestId('tg-link-button')
const tap = async (element = button()) => {
  fireEvent.click(element)
  await pass(0)
}
const sheet = () => screen.queryByTestId('tg-link-sheet')
const inSheet = () => within(sheet()!)
const bot = () => inSheet().queryByTestId('tg-open') as HTMLAnchorElement | null
const again = () => inSheet().getByTestId('tg-start-again')
const close = async () => {
  await tap(inSheet().getByRole('button', { name: ru.ui.close }))
  await pass(1000) // the sheet slides away
}

describe('starting (P7-S7)', () => {
  it('opens the sheet at the tap, shows that it is working, then the link and its QR', async () => {
    let answer: (link: Start) => void = () => {}
    startTelegramLink.mockReturnValue(new Promise((resolve) => (answer = resolve)))
    show()
    expect(textOf(button())).toBe(t('connect'))
    await tap()
    expect(sheet()).toBeTruthy()
    expect(again()?.getAttribute('aria-busy')).toBe('true')
    expect(bot()).toBeNull()
    expect(checkTelegramLink).not.toHaveBeenCalled()

    answer(link())
    await pass(0)
    expect(bot()?.getAttribute('href')).toBe(url('a'))
    expect(bot()?.getAttribute('target')).toBe('_blank')
    expect(bot()?.getAttribute('rel')).toBe('noopener noreferrer')
    expect(inSheet().getByTestId('tg-link-qr').querySelector('[data-token="a"]')).toBeTruthy()
    expect(inSheet().getByText(t('waiting', STUDENT))).toBeTruthy()
    expect(inSheet().getByText(t('scanHint', STUDENT))).toBeTruthy()
  })

  it('speaks to staff with «вы»', async () => {
    show(<TelegramLinkButton role="teacher" />)
    await tap()
    expect(t('waiting', { role: 'teacher' })).not.toBe(t('waiting', STUDENT))
    expect(inSheet().getByText(t('waiting', { role: 'teacher' }))).toBeTruthy()
    expect(inSheet().getByText(t('scanHint', { role: 'teacher' }))).toBeTruthy()
  })

  it('opens the bot by itself on a phone, and never on a computer', async () => {
    show()
    await tap()
    expect(opened).not.toHaveBeenCalled()
    await close()
    finger = true
    await tap()
    expect(opened).toHaveBeenCalledExactlyOnceWith(url('a'), '_blank', 'noopener,noreferrer')
  })

  it('does not try to when the answer came too late for the browser', async () => {
    finger = true
    tapCounts = false
    show()
    await tap()
    expect(opened).not.toHaveBeenCalled()
    expect(bot()?.getAttribute('href')).toBe(url('a'))
  })

  it('does not open it for somebody who has closed the sheet meanwhile', async () => {
    finger = true
    let answer: (link: Start) => void = () => {}
    startTelegramLink.mockReturnValue(new Promise((resolve) => (answer = resolve)))
    show()
    await tap()
    await close()
    answer(link())
    await pass(0)
    expect(opened).not.toHaveBeenCalled()
  })

  it('stays open under the second tap of a quick double tap, which falls beside the sheet', async () => {
    finger = true
    let answer: (link: Start) => void = () => {}
    startTelegramLink.mockReturnValue(new Promise((resolve) => (answer = resolve)))
    const beside = async (later: number) => {
      await pass(later)
      fireEvent.pointerDown(sheet()!)
      fireEvent.click(sheet()!)
      await pass(1000)
    }
    show()
    await tap()
    await beside(150)
    answer(link())
    await pass(0)
    expect(bot()).toBeTruthy()
    expect(opened).toHaveBeenCalledOnce()
    await beside(0) // a second later it closes the sheet, as everywhere
    expect(sheet()).toBeNull()
  })

  it('goes away with Esc at once: only a press beside it is taken for the second tap', async () => {
    show()
    await tap()
    fireEvent(sheet()!, new Event('cancel', { cancelable: true }))
    await pass(300)
    expect(sheet()).toBeNull()
  })

  it('can be opened again when the browser itself has closed the sheet in that moment, as a second Esc does', async () => {
    show()
    await tap()
    act(() => (sheet() as HTMLDialogElement).close())
    await pass(0)
    expect(sheet()).toBeNull()
    await tap()
    expect((sheet() as HTMLDialogElement).open).toBe(true)
    expect(bot()?.getAttribute('href')).toBe(url('a'))
  })

  it('asks for one link only: a second tap brings the same one, for a new one would end it', async () => {
    show()
    await tap()
    await tap()
    await close()
    expect(sheet()).toBeNull()
    await tap()
    expect(startTelegramLink).toHaveBeenCalledTimes(1)
    expect(bot()?.getAttribute('href')).toBe(url('a'))
  })

  it('says inside the sheet what went wrong and lets the person try again', async () => {
    startTelegramLink.mockResolvedValueOnce({ ok: false, error: { key: 'errors.rate_limited' } })
    show()
    await tap()
    expect(inSheet().getByText(ru.errors.rate_limited)).toBeTruthy()
    expect(inSheet().queryByText(t('waiting', STUDENT))).toBeNull()
    expect(inSheet().queryByTestId('tg-link-qr')).toBeNull()
    expect(inSheet().queryByText(t('scanHint', STUDENT))).toBeNull()
    expect(textOf(again())).toBe(t('connect'))
    await pass(30_000)
    expect(checkTelegramLink).not.toHaveBeenCalled()

    await tap(again())
    expect(bot()?.getAttribute('href')).toBe(url('a'))
    expect(inSheet().queryByText(ru.errors.rate_limited)).toBeNull()
  })

  it('is told offline that it needs the internet, without a sheet', async () => {
    online.value = false
    show()
    await tap()
    expect(sheet()).toBeNull()
    expect(screen.getByText(ru.ui.offlineAction)).toBeTruthy()
    expect(startTelegramLink).not.toHaveBeenCalled()
  })
})

describe('waiting for «Start»', () => {
  it('asks every three seconds; when the bot was started, the sheet closes and the page says so', async () => {
    show()
    await tap()
    const asked = checkTelegramLink.mock.calls.length
    await pass(6000)
    expect(checkTelegramLink).toHaveBeenCalledTimes(asked + 2)
    checkTelegramLink.mockResolvedValue({ ok: true, data: { username: 'aru_t' } })
    await pass(3000)
    expect(screen.getByText(t('connected'))).toBeTruthy()
    await pass(1000)
    expect(sheet()).toBeNull()
    const last = checkTelegramLink.mock.calls.length
    await pass(60_000)
    expect(checkTelegramLink).toHaveBeenCalledTimes(last)
  })

  it('goes on after the sheet was closed: the bot may be open in the other window', async () => {
    show()
    await tap()
    await close()
    checkTelegramLink.mockResolvedValue({ ok: true, data: { username: null } })
    await pass(3000)
    expect(screen.getByText(t('connected'))).toBeTruthy()
  })

  it('goes on after a failed question', async () => {
    checkTelegramLink.mockRejectedValueOnce(new TypeError('Failed to fetch'))
    checkTelegramLink.mockResolvedValueOnce({ ok: false, error: { key: 'errors.generic' } })
    show()
    await tap()
    await pass(3000)
    expect(bot()?.getAttribute('href')).toBe(url('a'))
    expect(inSheet().queryByText(ru.errors.generic)).toBeNull()
    checkTelegramLink.mockResolvedValue({ ok: true, data: { username: 'aru_t' } })
    await pass(3000)
    expect(screen.getByText(t('connected'))).toBeTruthy()
  })

  it('stops after ten minutes, says that the link has expired, and brings a new one', async () => {
    show()
    await tap()
    await pass(TEN_MINUTES - 6000)
    expect(bot()?.getAttribute('href')).toBe(url('a'))
    await pass(9000)
    expect(bot()).toBeNull()
    expect(inSheet().queryByTestId('tg-link-qr')).toBeNull()
    expect(inSheet().queryByText(t('scanHint', STUDENT))).toBeNull()
    expect(inSheet().getByText(t('expired', STUDENT))).toBeTruthy()
    const asked = checkTelegramLink.mock.calls.length
    await pass(60_000)
    expect(checkTelegramLink).toHaveBeenCalledTimes(asked)

    startTelegramLink.mockResolvedValue(link('b'))
    await tap(again())
    expect(bot()?.getAttribute('href')).toBe(url('b'))
    expect(inSheet().queryByText(t('expired', STUDENT))).toBeNull()
  })

  it('also stops when no question gets through any more', async () => {
    show()
    await tap()
    checkTelegramLink.mockRejectedValue(new TypeError('Failed to fetch'))
    await pass(TEN_MINUTES + 6000)
    expect(bot()).toBeNull()
    expect(inSheet().getByText(t('expired', STUDENT))).toBeTruthy()
  })

  it('ends with the page', async () => {
    const { unmount } = show()
    await tap()
    const asked = checkTelegramLink.mock.calls.length
    unmount()
    await pass(30_000)
    expect(checkTelegramLink).toHaveBeenCalledTimes(asked)
  })
})

describe('where it stands', () => {
  it('takes the words, the look and the test id of its place', () => {
    show(<TelegramLinkButton role="student" variant="white" label="Открыть" data-testid="me-qr-telegram" />)
    expect(textOf(screen.getByTestId('me-qr-telegram'))).toBe('Открыть')
    expect(screen.getByTestId('me-qr-telegram').className).toContain('bg-white')
  })

  it('the card of /notifications starts the same thing', async () => {
    show(<TelegramPromo role="student" />)
    expect(within(screen.getByTestId('telegram-promo')).getByText(t('promo', STUDENT))).toBeTruthy()
    await tap()
    expect(bot()?.getAttribute('href')).toBe(url('a'))
  })

  it('goes away together with the page part that it stands in, and the words stay', async () => {
    let linked = () => {}
    function Place() {
      const [here, setHere] = useState(true)
      linked = () => setHere(false)
      return here && <TelegramLinkButton role="student" />
    }
    show(<Place />)
    await tap()
    // `checkTelegramLink` brings the page anew, without the button, before its answer is read
    checkTelegramLink.mockImplementation(async () => {
      linked()
      return { ok: true, data: { username: 'aru_t' } }
    })
    await pass(3000)
    expect(screen.queryByTestId('tg-link-button')).toBeNull()
    expect(screen.getByText(t('connected'))).toBeTruthy()
  })
})
