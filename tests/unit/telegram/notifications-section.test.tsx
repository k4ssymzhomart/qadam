// «Уведомления» of /me/settings (P7-S7, P7-S10): who sees which switches, saving, going back, unlinking.
import { act, fireEvent, screen, waitFor, within } from '@testing-library/react'
import { createTranslator } from 'next-intl'
import type { ReactElement } from 'react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { Toaster, ToastProvider } from '@/components/ui/toast'
import type { NotificationPrefs, TelegramLink } from '@/features/telegram/types'
import type { Viewer } from '@/lib/auth/viewer'
import type { ActionResult } from '@/lib/errors'
import ru from '../../../messages/ru.json'
import { textOf } from '../p3/text-of'
import { inIntl, renderWithIntl } from '../render'

vi.mock('server-only', () => ({}))
vi.mock('next/navigation', () => ({ unstable_rethrow: () => {} }))
const saveNotificationPrefs = vi.fn<(input: NotificationPrefs) => Promise<ActionResult>>()
const unlinkTelegram = vi.fn<() => Promise<ActionResult>>()
vi.mock('@/features/telegram/actions', () => ({
  saveNotificationPrefs,
  unlinkTelegram,
  startTelegramLink: vi.fn(),
  checkTelegramLink: vi.fn(),
}))
const bot = { value: { username: 'qadam_e2e_bot' } as { username: string } | null }
vi.mock('@/features/telegram/config', () => ({ telegramBot: () => bot.value }))
const row = { link: null as TelegramLink | null, prefs: { telegram: true, muted: [] } as NotificationPrefs }
const getTelegramState = vi.fn(async () => ({ bot: bot.value, link: row.link }))
const getNotificationPrefs = vi.fn(async () => row.prefs)
vi.mock('@/features/telegram/queries', () => ({ getTelegramState, getNotificationPrefs }))

const { NotificationSettings } = await import('@/features/telegram/components/notification-settings')
const { MUTABLE_KINDS } = await import('@/features/telegram/groups')

const t = createTranslator({ locale: 'ru', messages: ru, namespace: 'settings' })
const OK: ActionResult = { ok: true, data: undefined }
const LINK: TelegramLink = { username: 'aru_t', blocked: false }
const ALL: NotificationPrefs = { telegram: true, muted: [] }

const page = (ui: ReactElement | null) => (
  <ToastProvider>
    <h1>{ru.settings.title}</h1>
    {ui}
    <Toaster />
  </ToastProvider>
)
type Look = { role?: Viewer['role']; link?: TelegramLink | null; prefs?: NotificationPrefs; onboarded?: boolean }
async function section({ role = 'student', link = LINK, prefs = ALL, onboarded = true }: Look = {}) {
  row.link = link
  row.prefs = prefs
  return page(await NotificationSettings({ viewer: { id: 'me', role, onboarded } as Viewer }))
}
const show = async (look?: Look) => renderWithIntl(await section(look))
const labels = () =>
  within(screen.getByTestId('settings-notifications'))
    .getAllByRole('switch')
    .map((el) => el.dataset.testid)
const toggle = (name: string) => screen.getByTestId(name)
const isOn = (name: string) => toggle(name).getAttribute('aria-checked') === 'true'
const MASTER = 'settings-telegram-master'

beforeEach(() => {
  vi.clearAllMocks()
  bot.value = { username: 'qadam_e2e_bot' }
  saveNotificationPrefs.mockResolvedValue(OK)
  unlinkTelegram.mockResolvedValue(OK)
})

describe('who sees what (P7-S10)', () => {
  it('a student: the main switch and the seven groups, the quiet hours as words', async () => {
    await show()
    expect(labels()).toEqual([
      MASTER,
      'settings-notif-forYou',
      'settings-notif-mySignups',
      'settings-notif-reminders',
      'settings-notif-reviews',
      'settings-notif-teams',
      'settings-notif-certificates',
      'settings-notif-digest',
    ])
    expect(textOf(screen.getByTestId('settings-notifications'))).toContain(
      textOf({ textContent: t('quietHours') } as Element),
    )
  })

  it.each(['teacher', 'school_admin'] as const)('%s: the main switch and the weekly summary', async (role) => {
    await show({ role })
    expect(labels()).toEqual([MASTER, 'settings-notif-staffDigest'])
  })

  it.each(['committee', 'admin'] as const)('%s: the main switch alone', async (role) => {
    await show({ role })
    expect(labels()).toEqual([MASTER])
  })

  it('no bot: nothing at all, and nothing is read', async () => {
    bot.value = null
    await show()
    expect(screen.queryByTestId('settings-notifications')).toBeNull()
    expect(getTelegramState).not.toHaveBeenCalled()
    expect(getNotificationPrefs).not.toHaveBeenCalled()
  })

  it('before the questions are answered there is no row for the choice, so nothing is offered', async () => {
    await show({ onboarded: false })
    expect(screen.queryByTestId('settings-notifications')).toBeNull()
  })
})

describe('the switches', () => {
  it('shows what is stored; a group is off as soon as all of its kinds are muted', async () => {
    const { withGroup } = await import('@/features/telegram/groups')
    await show({ prefs: { telegram: true, muted: withGroup('teams', false, []) } })
    expect(isOn(MASTER)).toBe(true)
    expect(isOn('settings-notif-teams')).toBe(false)
    expect(isOn('settings-notif-digest')).toBe(true)
  })

  it('saves everything as it stands and says so once', async () => {
    const { rerender } = await show()
    fireEvent.click(toggle('settings-notif-digest'))
    expect(isOn('settings-notif-digest')).toBe(false) // under the finger, before the answer
    const sent = saveNotificationPrefs.mock.calls[0]![0]
    expect(sent.telegram).toBe(true)
    expect(sent.muted.length).toBeGreaterThan(0)
    expect(sent.muted.every((kind) => MUTABLE_KINDS.includes(kind))).toBe(true)
    expect(await screen.findByText(ru.ui.saved)).toBeTruthy()
    // The action has ended and only the stored value counts. `rerender` loses its props when it comes in the same moment.
    await waitFor(() => expect(isOn('settings-notif-digest')).toBe(true))
    rerender(inIntl(await section({ prefs: sent })))
    expect(isOn('settings-notif-digest')).toBe(false)
  })

  it('goes back when the server refuses, and says why', async () => {
    saveNotificationPrefs.mockResolvedValue({ ok: false, error: { key: 'errors.generic' } })
    await show()
    fireEvent.click(toggle(MASTER))
    expect(isOn(MASTER)).toBe(false)
    expect(await screen.findByText(ru.errors.generic)).toBeTruthy()
    await waitFor(() => expect(isOn(MASTER)).toBe(true))
    expect(screen.queryByText(ru.ui.saved)).toBeNull()
  })

  it('goes back when no answer comes at all', async () => {
    saveNotificationPrefs.mockRejectedValue(new TypeError('Failed to fetch'))
    await show()
    fireEvent.click(toggle('settings-notif-reminders'))
    expect(await screen.findByText(ru.errors.generic)).toBeTruthy()
    await waitFor(() => expect(isOn('settings-notif-reminders')).toBe(true))
  })

  it('two quick taps on one switch: the second is sent as well, and only it is confirmed', async () => {
    const answers: ((result: ActionResult) => void)[] = []
    saveNotificationPrefs.mockImplementation(() => new Promise((resolve) => answers.push(resolve)))
    await show()
    fireEvent.click(toggle('settings-notif-teams'))
    fireEvent.click(toggle('settings-notif-teams'))
    expect(isOn('settings-notif-teams')).toBe(true)
    expect(saveNotificationPrefs).toHaveBeenCalledTimes(2)
    expect(saveNotificationPrefs.mock.calls[1]![0]).toEqual(ALL)

    await act(async () => answers[0]!(OK))
    expect(isOn('settings-notif-teams')).toBe(true)
    expect(screen.queryByText(ru.ui.saved)).toBeNull()
    await act(async () => answers[1]!(OK))
    expect(await screen.findAllByText(ru.ui.saved)).toHaveLength(1)
  })

  it('two quick taps on two switches: the second one carries the first', async () => {
    saveNotificationPrefs.mockImplementation(() => new Promise(() => {}))
    await show()
    fireEvent.click(toggle('settings-notif-teams'))
    fireEvent.click(toggle('settings-notif-digest'))
    const [first, second] = saveNotificationPrefs.mock.calls.map(([prefs]) => prefs.muted)
    expect(second).toEqual(expect.arrayContaining(first!))
    expect(second!.length).toBeGreaterThan(first!.length)
    expect(isOn('settings-notif-teams')).toBe(false)
    expect(isOn('settings-notif-digest')).toBe(false)
  })

  it('an old failure behind a newer tap stays silent: the newer one speaks', async () => {
    const answers: ((result: ActionResult) => void)[] = []
    saveNotificationPrefs.mockImplementation(() => new Promise((resolve) => answers.push(resolve)))
    await show()
    fireEvent.click(toggle('settings-notif-teams'))
    fireEvent.click(toggle('settings-notif-digest'))
    await act(async () => answers[0]!({ ok: false, error: { key: 'errors.generic' } }))
    expect(screen.queryByText(ru.errors.generic)).toBeNull()
    await act(async () => answers[1]!(OK))
    expect(await screen.findByText(ru.ui.saved)).toBeTruthy()
  })

  it('with the main switch off the groups rest and keep their state', async () => {
    await show({ prefs: { telegram: false, muted: [] } })
    expect(isOn(MASTER)).toBe(false)
    expect((toggle('settings-notif-digest') as HTMLButtonElement).disabled).toBe(true)
    expect(isOn('settings-notif-digest')).toBe(true)
    fireEvent.click(toggle(MASTER))
    expect((toggle('settings-notif-digest') as HTMLButtonElement).disabled).toBe(false)
    expect(saveNotificationPrefs).toHaveBeenCalledExactlyOnceWith(ALL)
  })
})

describe('the Telegram of this account (P7-S7)', () => {
  it('not linked: the row that starts it, and no «Отвязать»', async () => {
    await show({ link: null })
    expect(textOf(screen.getByTestId('settings-telegram-connect'))).toBe(t('telegram.connect'))
    expect(screen.queryByTestId('settings-telegram-status')).toBeNull()
  })

  it('linked: who it is; an account without a name in Telegram has none', async () => {
    const { rerender } = await show()
    const status = () => textOf(screen.getByTestId('settings-telegram-status'))
    expect(status()).toContain(t('telegram.connected'))
    expect(status()).toContain('@aru_t')
    expect(screen.queryByTestId('settings-telegram-connect')).toBeNull()
    expect(screen.queryByTestId('settings-telegram-blocked')).toBeNull()
    rerender(inIntl(await section({ link: { username: null, blocked: false } })))
    expect(status()).toContain(t('telegram.connected'))
    expect(status()).not.toContain('@')
  })

  it('a bot that was blocked in Telegram is said', async () => {
    await show({ link: { ...LINK, blocked: true } })
    expect(textOf(screen.getByTestId('settings-telegram-blocked'))).toBe(
      textOf({ textContent: t('telegram.blocked', { role: 'student' }) } as Element),
    )
  })

  it('«Отвязать» asks first', async () => {
    await show()
    fireEvent.click(screen.getByTestId('settings-telegram-unlink'))
    const dialog = await screen.findByRole('dialog')
    expect(textOf(dialog)).toContain(t('telegram.unlinkTitle'))
    expect(textOf(dialog)).toContain(t('telegram.unlinkBody'))
    fireEvent.click(within(dialog).getByRole('button', { name: ru.ui.cancel }))
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
    expect(unlinkTelegram).not.toHaveBeenCalled()
  })

  it('and then takes the link away', async () => {
    await show()
    fireEvent.click(screen.getByTestId('settings-telegram-unlink'))
    fireEvent.click(within(await screen.findByRole('dialog')).getByRole('button', { name: t('telegram.unlink') }))
    expect(await screen.findByText(t('telegram.unlinked'))).toBeTruthy()
    expect(unlinkTelegram).toHaveBeenCalledTimes(1)
  })

  it('a refusal stays in the question', async () => {
    unlinkTelegram.mockResolvedValue({ ok: false, error: { key: 'errors.generic' } })
    await show()
    fireEvent.click(screen.getByTestId('settings-telegram-unlink'))
    const dialog = await screen.findByRole('dialog')
    fireEvent.click(within(dialog).getByRole('button', { name: t('telegram.unlink') }))
    expect(await within(dialog).findByText(ru.errors.generic)).toBeTruthy()
  })
})
