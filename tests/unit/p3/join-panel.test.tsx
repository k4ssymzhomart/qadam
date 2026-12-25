import { fireEvent, screen, waitFor, within } from '@testing-library/react'
import type { ComponentProps } from 'react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { Toaster, ToastProvider } from '@/components/ui/toast'
import type { ActionResult } from '@/lib/errors'
import type { JoinState } from '@/features/volunteer/types'
import ru from '../../../messages/ru.json'
import { inIntl, renderWithIntl } from '../render'
import { textOf } from './text-of'

const leaveInitiative = vi.fn<(input: unknown) => Promise<ActionResult<{ promoted: number }>>>()
vi.mock('@/features/volunteer/actions', () => ({
  leaveInitiative,
  joinInitiative: vi.fn(),
  deleteInitiativeDraft: vi.fn(),
}))
vi.mock('@/features/onboarding/actions', () => ({ submitSchoolJoinCode: vi.fn() }))
vi.mock('next/navigation', async (original) => ({
  ...(await original<object>()),
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), refresh: vi.fn() }),
}))

const { JoinPanel } = await import('@/features/volunteer/components/join-panel')

const t = ru.volunteer
type Detail = ComponentProps<typeof JoinPanel>['detail']
const page = (state: JoinState, detail: Partial<Detail> = {}, full = false) => (
  <ToastProvider>
    <JoinPanel
      initiative={{
        id: 'i-1',
        title: 'Субботник',
        capacity: 10,
        taken: full ? 10 : 3,
        waitlistEnabled: state !== 'full',
        gradeMin: 9,
        gradeMax: 11,
      }}
      detail={{
        state,
        format: 'offline',
        hoursLabel: '3',
        queue: null,
        canLeave: false,
        overlap: null,
        myHoursLabel: null,
        certificateCode: null,
        reason: null,
        ...detail,
      }}
    />
    <Toaster />
  </ToastProvider>
)
const show = (...args: Parameters<typeof page>) => renderWithIntl(page(...args))
const panel = () => screen.getByTestId('volunteer-join-panel')
const controls = () => [...within(panel()).queryAllByRole('button'), ...within(panel()).queryAllByRole('link')]
const names = () => controls().map((control) => textOf(control))

beforeEach(() => {
  vi.clearAllMocks()
  leaveInitiative.mockResolvedValue({ ok: true, data: { promoted: 0 } })
})

describe('what a student can do with an action (docs/02 §7.7)', () => {
  it.each<[string, JoinState, Partial<Detail>, boolean, string[]]>([
    ['open', 'open', {}, false, [t.join]],
    ['full, with a waitlist', 'waitlist', { queue: 3 }, true, [t.waitlist]],
    ['full', 'full', {}, true, []],
    ['another grade', 'ineligible', {}, false, []],
    ['closed', 'closed', {}, false, []],
    ['no school yet', 'unconfirmed', {}, false, [t.verifyToJoin]],
    ['joined', 'registered', { canLeave: true }, false, [t.cancel, ru.home.cta.qr]],
    ['joined and begun', 'registered', {}, false, [ru.home.cta.qr]],
    ['waiting', 'waitlisted', { canLeave: true, queue: 2 }, true, [t.leaveWaitlist]],
    ['waiting and begun', 'waitlisted', { queue: 2 }, true, []],
    ['marked', 'pending', {}, false, []],
    ['confirmed', 'confirmed', { myHoursLabel: '3' }, false, []],
    ['confirmed, with a certificate', 'confirmed', { certificateCode: 'QDM' }, false, [t.detail.openCertificate]],
    ['cancelled', 'cancelled', { reason: 'Дождь' }, false, []],
    ['past', 'past', {}, false, []],
    ['own, with the teacher', 'ownPending', {}, false, []],
    ['own, returned', 'ownDraft', { reason: 'Мало деталей' }, false, [t.detail.deleteDraft, t.fixResend]],
    ['own, never sent', 'ownDraft', {}, false, [t.detail.deleteDraft, ru.home.cta.draft]],
  ])('%s', (_, state, detail, full, expected) => {
    show(state, detail, full)
    expect(names()).toEqual(expected)
  })

  it('says why, and where the student stands', () => {
    const { rerender } = show('waitlist', { queue: 3 }, true)
    const says = (...args: Parameters<typeof page>) => {
      rerender(inIntl(page(...args)))
      return textOf(panel())
    }
    expect(textOf(panel())).toContain('3')
    expect(says('ineligible')).toContain('Для 9–11 классов')
    expect(says('cancelled', { reason: 'Дождь' })).toContain('Дождь')
    expect(says('pending')).toContain(t.detail.awaitConfirmBody)
    expect(says('ownPending')).toContain(t.detail.approvalBody)
    expect(says('ownDraft', { reason: 'Мало деталей' })).toContain('Мало деталей')
    // The hours stand in the pill, not a second time as a tag
    expect(says('confirmed', { myHoursLabel: '3' }).match(/\+3 ч/g)).toHaveLength(1)
  })

  it('the fix goes to the form of this action', () => {
    show('ownDraft', { reason: 'Мало деталей' })
    expect(screen.getByTestId('volunteer-fix-resend').getAttribute('href')).toBe('/volunteer/new?edit=i-1')
  })
})

describe('leaving (P3-S6)', () => {
  const ask = (id: string) => {
    const button = screen.getByTestId(id)
    button.focus()
    fireEvent.click(button)
    return within(screen.getByTestId('volunteer-leave-sheet'))
  }

  it('asks first, writes once, says so and goes on from the join button', async () => {
    const { rerender } = show('registered', { canLeave: true })
    expect(ask('volunteer-cancel-button').getByText(t.detail.cancelBody)).not.toBeNull()
    expect(leaveInitiative).not.toHaveBeenCalled()
    leaveInitiative.mockImplementation(async () => {
      rerender(inIntl(page('open'))) // the page brings the new state together with the answer
      return { ok: true, data: { promoted: 1 } }
    })
    fireEvent.click(screen.getByTestId('volunteer-cancel-confirm'))
    await waitFor(() => expect(screen.queryByTestId('volunteer-leave-sheet')).toBeNull())
    expect(leaveInitiative).toHaveBeenCalledExactlyOnceWith({ initiativeId: 'i-1' })
    expect(screen.getByText(t.leftToast)).not.toBeNull()
    expect(document.activeElement).toBe(screen.getByTestId('volunteer-join-button'))
  })

  it('has words of its own for the queue', async () => {
    show('waitlisted', { canLeave: true, queue: 2 }, true)
    const sheet = ask('volunteer-leave-queue')
    expect(sheet.getByText(t.detail.leaveQueueBody)).not.toBeNull()
    fireEvent.click(screen.getByTestId('volunteer-leave-queue-confirm'))
    await waitFor(() => expect(screen.getByText(t.leftWaitlistToast)).not.toBeNull())
  })

  it('stays open with the error when the server refuses', async () => {
    leaveInitiative.mockResolvedValue({ ok: false, error: { key: 'errors.event_started' } })
    show('registered', { canLeave: true })
    const sheet = ask('volunteer-cancel-button')
    fireEvent.click(screen.getByTestId('volunteer-cancel-confirm'))
    await waitFor(() => expect(sheet.getByText(ru.errors.event_started)).not.toBeNull())
    expect(screen.getByTestId('volunteer-cancel-confirm')).not.toBeNull()
  })
})
