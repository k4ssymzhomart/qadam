// Every other place where linking starts (P7-S7, P7-S9): there without a link, gone or changed with one, and without a bot
// nothing at all.
import { act, cleanup, fireEvent, screen, within } from '@testing-library/react'
import { createTranslator } from 'next-intl'
import type { ReactElement } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { Toaster, ToastProvider } from '@/components/ui/toast'
import type { TelegramOffer } from '@/features/telegram/types'
import type { Viewer } from '@/lib/auth/viewer'
import type { ActionResult } from '@/lib/errors'
import ru from '../../../messages/ru.json'
import { textOf } from '../p3/text-of'
import { renderWithIntl } from '../render'

vi.mock('next-intl/server', () => ({
  getLocale: async () => 'ru',
  getTranslations: async (namespace: never) => createTranslator({ locale: 'ru', messages: ru, namespace }),
}))
const refreshPage = vi.fn()
vi.mock('next/navigation', async (original) => ({
  ...(await original<object>()),
  usePathname: () => '/here',
  useRouter: () => ({ refresh: refreshPage, replace: vi.fn(), push: vi.fn(), back: vi.fn() }),
  useSearchParams: () => new URLSearchParams(),
  unstable_rethrow: () => {},
}))
let viewer: Viewer
vi.mock('@/lib/auth/viewer', () => ({
  requireOnboarded: async () => viewer,
  requireViewer: async () => viewer,
  hasRole: () => true,
}))

/** What the page finds out: null without a bot */
let offer: TelegramOffer
vi.mock('@/features/telegram/queries', () => ({ getTelegramOffer: async () => offer }))
vi.mock('@/features/telegram/config', () => ({ telegramBot: () => offer && { username: offer.bot } }))
type Sent = ActionResult<{ state: 'active' | 'redeemed' | 'void' }>
const sendCouponToTelegram = vi.fn<(input: { slug: string }) => Promise<Sent>>()
const startTelegramLink = vi.fn(async () => ({ ok: false, error: { key: 'errors.generic' } }))
vi.mock('@/features/telegram/actions', () => ({ sendCouponToTelegram, startTelegramLink, checkTelegramLink: vi.fn() }))

// What else the pages ask for: a student without an action today, notifications, a teacher who waits
const noRow = { data: null, error: null }
const query = new Proxy({}, { get: (_, key) => () => (key === 'maybeSingle' ? Promise.resolve(noRow) : query) })
vi.mock('@/lib/supabase/server', () => ({
  createClient: async () => ({ from: () => query, rpc: async () => ({ data: 'qadam:p:x', error: null }) }),
}))
vi.mock('@/features/volunteer/actions', () => ({ rotateParticipantToken: vi.fn() }))
let hasNotifications = true
const row = { id: 'a', kind: 'initiative.published', art: 'megaphone', title: 'Новая акция', body: null }
vi.mock('@/features/notifications/queries', () => ({
  getNotifications: async () => ({
    groups: hasNotifications
      ? [{ key: 'today', rows: [{ ...row, timeLabel: '10:00', unread: false, href: null }] }]
      : [],
    unreadIds: [],
  }),
}))
vi.mock('@/features/notifications/actions', () => ({ markNotificationsRead: vi.fn() }))
vi.mock('@/features/notifications/unread', () => ({ recheckUnread: vi.fn(), useUnread: () => false }))
vi.mock('@/features/reviews/queries', () => ({ getTeacherInbox: vi.fn(), getInboxDot: vi.fn() }))
vi.mock('@/features/reviews/components/inbox', () => ({ Inbox: () => null }))
vi.mock('@/features/admin/queries', () => ({ getWaitingCounts: vi.fn() }))
vi.mock('@/features/certificates/awards', () => ({ getMyAwards: vi.fn() }))
vi.mock('@/features/onboarding/queries', () => ({ getActiveSchools: async () => [] }))
vi.mock('@/features/onboarding/components/reapply-form', () => ({ ReapplyForm: () => null }))

const { default: QrPage } = await import('@/app/(app)/me/qr/page')
const { default: QrLoading } = await import('@/app/(app)/me/qr/loading')
const { default: CouponLoading } = await import('@/app/(app)/me/coupon/loading')
const { default: NotificationsPage } = await import('@/app/(app)/notifications/page')
const { default: TeacherPage } = await import('@/app/(app)/(teacher)/teacher/(inbox)/page')
const { CouponTelegram } = await import('@/features/telegram/components/coupon-telegram')

const BOT = 'qadam_e2e_bot'
const LINKED = { bot: BOT, linked: true }
const NOT_LINKED = { bot: BOT, linked: false }
const t = createTranslator({ locale: 'ru', messages: ru, namespace: 'settings.telegram' })
const who = (change: Partial<Viewer> = {}) =>
  ({ id: 'me', role: 'student', displayName: 'Аружан С.', ...change }) as Viewer
const show = (ui: ReactElement | null) =>
  renderWithIntl(
    <ToastProvider>
      {ui}
      <Toaster />
    </ToastProvider>,
  )
const button = () => screen.queryByTestId('tg-link-button')
const follows = (first: Element, second: Element) =>
  Boolean(first.compareDocumentPosition(second) & Node.DOCUMENT_POSITION_FOLLOWING)
const starts = async (element: HTMLElement) => {
  await act(async () => fireEvent.click(element))
  expect(startTelegramLink).toHaveBeenCalledTimes(1)
  expect(screen.getByTestId('tg-link-sheet')).toBeTruthy()
}

beforeEach(() => {
  vi.clearAllMocks()
  viewer = who()
  offer = NOT_LINKED
  hasNotifications = true
})

describe('/me/qr (docs/02 §7.8)', () => {
  const page = async () => show(await QrPage())
  const here = () => screen.getByTestId('me-qr-telegram')
  const buttons = () => screen.getAllByRole('button').map(textOf)

  it('linked: opens the chat, with the command under the button, above «Обновить код»', async () => {
    offer = LINKED
    await page()
    expect(here().getAttribute('href')).toBe(`https://t.me/${BOT}`)
    expect(here().getAttribute('target')).toBe('_blank')
    expect(here().getAttribute('rel')).toBe('noopener noreferrer')
    expect(textOf(here())).toBe(`${ru.volunteer.qr.openTelegram} ${ru.ui.newTab}`)
    expect(textOf(here().nextElementSibling)).toBe(ru.volunteer.qr.telegramHint)
    expect(follows(here(), screen.getByTestId('participant-qr-rotate'))).toBe(true)
  })

  it('not linked: the same words start the linking', async () => {
    await page()
    expect(here().tagName).toBe('BUTTON')
    expect(textOf(here())).toBe(ru.volunteer.qr.openTelegram)
    expect(screen.queryByText(ru.volunteer.qr.telegramHint)).toBeNull()
    await starts(here())
  })

  it('no bot: only «Обновить код», on the page and while it loads', async () => {
    offer = null
    await page()
    expect(screen.queryByTestId('me-qr-telegram')).toBeNull()
    expect(buttons()).toContain(ru.volunteer.qr.renew)
    cleanup()
    show(await QrLoading())
    expect(buttons()).toEqual([ru.volunteer.qr.renew])
  })

  it('the place of the button is kept while the page loads', async () => {
    show(await QrLoading())
    expect(buttons()).toEqual([ru.volunteer.qr.openTelegram, ru.volunteer.qr.renew])
  })
})

describe('/notifications (docs/02 §7.30)', () => {
  const page = async () => show(await NotificationsPage())
  const card = () => screen.queryByTestId('telegram-promo')

  it('not linked: the card stands between the segments and the rows, and starts the linking', async () => {
    await page()
    expect(follows(screen.getAllByRole('tab').at(-1)!, card()!)).toBe(true)
    expect(follows(card()!, screen.getByTestId('notification-item'))).toBe(true)
    expect(textOf(card())).toContain(t('promo', { role: 'student' }))
    await starts(within(card()!).getByTestId('tg-link-button'))
  })

  it('it is there as well when nothing has happened yet', async () => {
    hasNotifications = false
    await page()
    expect(follows(card()!, screen.getByText(ru.notifications.empty))).toBe(true)
  })

  it.each([
    ['linked', LINKED],
    ['no bot', null],
  ])('%s: no card and no empty place for one', async (_, state) => {
    offer = state
    for (hasNotifications of [true, false]) {
      await page()
      expect(card()).toBeNull()
      expect(document.querySelectorAll('.px-page:empty')).toHaveLength(0)
      cleanup()
    }
  })
})

describe('the waiting teacher (docs/01 §6.4)', () => {
  const INK = 'bg-ink'
  const page = async () => show(await TeacherPage())
  const browse = () => screen.getByTestId('teacher-browse')
  beforeEach(() => {
    viewer = who({ role: 'teacher', teacherStatus: 'pending', isStaff: false })
  })

  it('not linked: «Связать Telegram» is the one ink button', async () => {
    await page()
    expect(button()!.className).toContain(INK)
    expect(browse().className).not.toContain(INK)
    await starts(button()!)
  })

  it.each([
    ['linked', LINKED],
    ['no bot', null],
  ])('%s: «Смотреть витрину» is', async (_, state) => {
    offer = state
    await page()
    expect(button()).toBeNull()
    expect(browse().className).toContain(INK)
  })
})

describe('/me/coupon: «Получить купон в Telegram» (P7-S9)', () => {
  const place = async () => show(await CouponTelegram({ viewer, slug: 'launch' }))
  const press = () => act(async () => fireEvent.click(button()!))
  const rests = () => button()!.getAttribute('aria-disabled') === 'true'
  afterEach(() => vi.useRealTimers())

  it('not linked: starts the linking; the bot brings the coupon after «Start»', async () => {
    await place()
    expect(textOf(button())).toBe(ru.launch.coupon.telegram)
    await starts(button()!)
    expect(sendCouponToTelegram).not.toHaveBeenCalled()
  })

  it('linked: sends it, says so, and rests for thirty seconds', async () => {
    vi.useFakeTimers()
    sendCouponToTelegram.mockResolvedValue({ ok: true, data: { state: 'active' } })
    offer = LINKED
    await place()
    await press()
    expect(sendCouponToTelegram).toHaveBeenCalledExactlyOnceWith({ slug: 'launch' })
    expect(screen.getByText(t('sentToTelegram'))).toBeTruthy()
    expect(rests()).toBe(true)
    await press()
    await act(() => vi.advanceTimersByTimeAsync(29_000))
    await press()
    expect(sendCouponToTelegram).toHaveBeenCalledTimes(1)
    await act(() => vi.advanceTimersByTimeAsync(1_000))
    expect(rests()).toBe(false)
    await press()
    expect(sendCouponToTelegram).toHaveBeenCalledTimes(2)
    expect(refreshPage).not.toHaveBeenCalled()
  })

  it('used or void meanwhile: the bot has said it, and the page reads itself again', async () => {
    sendCouponToTelegram.mockResolvedValue({ ok: true, data: { state: 'redeemed' } })
    offer = LINKED
    await place()
    await press()
    expect(refreshPage).toHaveBeenCalledTimes(1)
  })

  it('refused: the reason, and it may be tried again at once', async () => {
    sendCouponToTelegram.mockResolvedValue({ ok: false, error: { key: 'errors.telegram_blocked' } })
    offer = LINKED
    await place()
    await press()
    expect(screen.getByText(ru.errors.telegram_blocked)).toBeTruthy()
    expect(rests()).toBe(false)
    expect(refreshPage).not.toHaveBeenCalled()
  })

  it('unlinked meanwhile, in the bot or on another device: the page reads itself again, and the button links', async () => {
    sendCouponToTelegram.mockResolvedValue({ ok: false, error: { key: 'errors.telegram_not_linked' } })
    offer = LINKED
    await place()
    await press()
    expect(screen.getByText(ru.errors.telegram_not_linked)).toBeTruthy()
    expect(refreshPage).toHaveBeenCalledTimes(1)
  })

  it('no bot: nothing', async () => {
    offer = null
    await place()
    expect(button()).toBeNull()
  })

  it('its place is kept, unseen, while the coupon is read, so that the card does not move; not without a bot', async () => {
    // jsdom has no styles: what is unseen is still found there
    const kept = () => screen.getAllByRole('button').map(textOf).includes(ru.launch.coupon.telegram)
    show(await CouponLoading())
    expect(kept()).toBe(true)
    expect(screen.getByText(ru.launch.coupon.telegram).closest('.invisible')).toBeTruthy()
    cleanup()
    offer = null
    show(await CouponLoading())
    expect(kept()).toBe(false)
  })
})
