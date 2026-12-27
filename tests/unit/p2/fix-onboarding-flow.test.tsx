import { act, fireEvent, screen, waitFor, within } from '@testing-library/react'
import { NextIntlClientProvider } from 'next-intl'
import { useState, type ComponentProps } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { Draft } from '@/features/onboarding/draft'
import type { ActionResult } from '@/lib/errors'
import ru from '../../../messages/ru.json'
import { renderWithIntl } from '../render'

// Onboarding after a refusal, a repeat, a lost reply and a step back (P2 §6, §9.4 walkthrough).
const replace = vi.fn()
type Completed = { verified: boolean; already?: { grade: number } }
const onboarding = {
  completeOnboarding: vi.fn<(input: unknown) => Promise<ActionResult<Completed>>>(),
  checkInvite: vi.fn<(input: unknown) => Promise<ActionResult<{ institution: string }>>>(),
  saveInterests: vi.fn<(input: unknown) => Promise<ActionResult>>(),
  submitSchoolJoinCode: vi.fn<(input: unknown) => Promise<ActionResult<{ verified: boolean }>>>(),
  reapplyTeacher: vi.fn<(input: unknown) => Promise<ActionResult>>(),
}
const privacy = {
  saveSignature: vi.fn<(input: unknown) => Promise<ActionResult>>(),
  setCommitteeVisibility: vi.fn<(input: unknown) => Promise<ActionResult>>(),
  requestGuardianConsent: vi.fn<() => Promise<ActionResult>>(),
}
vi.mock('next/navigation', async (original) => ({
  ...(await original<typeof import('next/navigation')>()),
  usePathname: () => '/onboarding',
  useRouter: () => ({ replace, push: () => {}, back: () => {}, refresh: () => {} }),
}))
vi.mock('@/features/onboarding/actions', () => onboarding)
vi.mock('@/features/privacy/actions', () => privacy)
vi.mock('@/features/profile/actions', () => ({ setLocale: vi.fn() }))
vi.mock('@/features/analytics/actions', () => ({ trackClientEvent: vi.fn(async () => {}) }))

const { OnboardingFlow } = await import('@/features/onboarding/components/onboarding-flow')
const { ConfirmSchoolButton, ConfirmSchoolSheet } = await import('@/features/onboarding/components/confirm-school')
const { ReapplyForm } = await import('@/features/onboarding/components/reapply-form')
const { DOUBLE_TAP_MS } = await import('@/features/onboarding/components/use-settled')

type Props = ComponentProps<typeof OnboardingFlow>
const ok = { ok: true as const, data: undefined }
const refused = (key: string, field?: string) => ({ ok: false as const, error: { key, ...(field && { field }) } })
const school = { id: '11111111-1111-4111-8111-111111111111', name: 'BINOM' } as Props['schools'][number]
const flow = (props: Partial<Props> = {}) => (
  <main>
    <OnboardingFlow
      schools={[school]}
      prefill={{ firstName: '', lastName: '', pseudonym: 'qadam-ab12c' }}
      saved={null}
      terms={<p>terms</p>}
      privacy={<p>policy</p>}
      {...props}
    />
  </main>
)
const inIntl = (props: Partial<Props>) => (
  <NextIntlClientProvider locale="ru" messages={ru} timeZone="Asia/Almaty">
    {flow(props)}
  </NextIntlClientProvider>
)
const at = (id: string) => screen.getByTestId(id) as HTMLInputElement
const type = (id: string, value: string) => fireEvent.change(at(id), { target: { value } })
/** Clicks like a person: the control has the focus first. */
const press = async (id: string) => {
  at(id).focus()
  await act(async () => fireEvent.click(at(id)))
}
const back = async () => {
  await act(async () => fireEvent.click(screen.getAllByRole('button', { name: ru.ui.back })[0]!))
}
const problem = () => screen.queryByTestId('onb-problem')
const describedBy = (id: string) =>
  (at(id).getAttribute('aria-describedby') ?? '')
    .split(' ')
    .map((ref) => document.getElementById(ref)?.textContent)
    .join(' ')
const draft = (value: Draft) => localStorage.setItem('qadam:onb:v1', JSON.stringify(value))
const stored = () => JSON.parse(localStorage.getItem('qadam:onb:v1') ?? 'null') as Draft | null

const named = { v: 1, firstName: 'Аружан', lastName: 'Сейткали', consent: true } as const
const studentDraft: Draft = { ...named, role: 'student', step: 3, schoolId: school.id, joinCode: 'WRONG1', grade: 9 }
const saved: NonNullable<Props['saved']> = {
  grade: 9,
  schoolName: 'BINOM',
  verified: false,
  interests: [],
  signature: 'pseudonym',
  committees: false,
}
const prefill = { firstName: 'Аружан', lastName: 'Сейткали', pseudonym: 'qadam-ab12c' }

beforeEach(() => {
  localStorage.clear()
  sessionStorage.clear()
  vi.clearAllMocks()
  vi.stubGlobal('scrollTo', () => {})
  onboarding.completeOnboarding.mockResolvedValue({ ok: true, data: { verified: false } })
  onboarding.checkInvite.mockResolvedValue({ ok: true, data: { institution: 'Demo University' } })
  onboarding.saveInterests.mockResolvedValue(ok)
  privacy.saveSignature.mockResolvedValue(ok)
  privacy.setCommitteeVisibility.mockResolvedValue(ok)
  privacy.requestGuardianConsent.mockResolvedValue(ok)
})
afterEach(() => {
  if (vi.isFakeTimers()) act(() => void vi.runOnlyPendingTimers()) // jsdom waits for its lost animation frame for ever
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

describe('what is missing on the first step', () => {
  it('each empty field of a student says it, and the first one has the focus', async () => {
    renderWithIntl(flow({ roleHint: 'student' }))
    await press('onb-next')
    expect(problem()).toBeNull()
    expect(describedBy('onb-first-name')).toContain(ru.onboarding.firstNameRequired)
    expect(describedBy('onb-last-name')).toContain(ru.onboarding.lastNameRequired)
    expect(describedBy('onb-consent')).toContain(ru.onboarding.consentRequired)
    expect(document.activeElement).toBe(at('onb-first-name'))

    type('onb-first-name', 'Аружан')
    type('onb-last-name', 'Сейткали')
    expect(at('onb-first-name').getAttribute('aria-invalid')).toBeNull()
    expect(at('onb-consent').getAttribute('aria-invalid')).toBe('true')
    await press('onb-next')
    expect(document.activeElement).toBe(at('onb-consent'))
    fireEvent.click(at('onb-consent'))
    await press('onb-next')
    expect(at('onb-step-2')).toBeTruthy()
  })
  it('speaks to a teacher with «вы»', async () => {
    renderWithIntl(flow({ roleHint: 'teacher' }))
    await press('onb-next')
    expect(describedBy('onb-first-name')).toContain(ru.onboarding.teacher.firstNameRequired)
    expect(describedBy('onb-last-name')).toContain(ru.onboarding.teacher.lastNameRequired)
    expect(describedBy('onb-consent')).toContain(ru.errors.terms_required)
  })
  it('asks for a grade with «ты» and leads to the tiles', async () => {
    draft({ ...studentDraft, grade: undefined })
    renderWithIntl(flow({ roleHint: 'student' }))
    await press('onb-next')
    expect(problem()?.textContent).toContain(ru.onboarding.gradeRequired)
    expect(document.activeElement).toBe(at('onb-grade-5'))
    await press('onb-next')
    expect(document.activeElement).toBe(at('onb-grade-5'))
    expect(onboarding.completeOnboarding).not.toHaveBeenCalled()
  })
})

describe('the form of address', () => {
  const step1 = async (first: string) => {
    type('onb-first-name', first)
    await press('onb-next')
  }
  it('follows a corrected name until the teacher writes it', async () => {
    renderWithIntl(flow({ roleHint: 'teacher' }))
    type('onb-last-name', 'Ахметова')
    type('onb-patronymic', 'Сериковна')
    fireEvent.click(at('onb-consent'))
    await step1('Гульнра')
    expect(at('onb-display-name').value).toBe('Гульнра Сериковна')
    await back()
    await step1('Гульнара')
    expect(at('onb-display-name').value).toBe('Гульнара Сериковна')

    type('onb-display-name', 'Гульнара апай')
    await back()
    await step1('Гүлнара')
    expect(at('onb-display-name').value).toBe('Гульнара апай')
  })
  it('may not be empty', async () => {
    draft({ ...named, role: 'teacher', step: 2 })
    renderWithIntl(flow({ roleHint: 'teacher' }))
    await press('onb-next')
    expect(describedBy('onb-display-name')).toContain(ru.onboarding.teacher.addressRequired)
    expect(problem()).toBeNull()
  })
})

describe('a student whose answers are already saved', () => {
  it('goes on with step 4 and keeps only what is left to ask', async () => {
    draft(studentDraft)
    onboarding.completeOnboarding.mockResolvedValue({ ok: true, data: { verified: false, already: { grade: 9 } } })
    renderWithIntl(flow({ roleHint: 'student' }))
    await press('onb-next')
    expect(at('onb-step-4')).toBeTruthy()
    expect(stored()).toEqual({ v: 1, phase: 'after', remaining: [4, 5, 6], codeWrong: true })
  })
  it('goes home when another tab has finished', async () => {
    draft(studentDraft)
    onboarding.completeOnboarding.mockResolvedValue({ ok: true, data: { verified: true, already: { grade: 9 } } })
    renderWithIntl(flow({ roleHint: 'student' }))
    localStorage.clear()
    await press('onb-next')
    expect(replace).toHaveBeenCalledWith('/home')
  })
  it('never sees step 1 again after a reload', async () => {
    draft(studentDraft)
    renderWithIntl(flow({ roleHint: 'student', saved, prefill }))
    expect(at('onb-step-4')).toBeTruthy()
    expect(JSON.stringify(stored())).not.toContain('WRONG1')
  })
})

describe('steps 4 to 6', () => {
  const after = (remaining: (4 | 5 | 6)[]): Draft => ({ v: 1, phase: 'after', remaining, codeWrong: true })

  it('finish after a resume with the saved interests and the notice about the code', async () => {
    draft(after([6]))
    renderWithIntl(flow({ prefill, saved: { ...saved, interests: ['ecology'] } }))
    await press('onb-next')
    const done = within(at('onb-done'))
    expect(done.getByText(ru.categories.ecology)).toBeTruthy()
    expect(at('onb-done').textContent).toContain(ru.onboarding.codeNotMatched)
    expect(stored()).toBeNull()
  })
  it('end with «Связать Telegram» when there is a bot and no link yet; linking leaves the screen as it is (P7-S7)', async () => {
    draft(after([6]))
    const { rerender } = renderWithIntl(flow({ prefill, saved, offerTelegram: true }))
    await press('onb-next')
    const offer = () => within(at('onb-done')).queryByTestId('tg-link-button')
    expect(offer()!.textContent).toBe(ru.settings.telegram.connect)
    rerender(inIntl({ prefill, saved, offerTelegram: false }))
    expect(offer()).toBeNull()
    expect(at('onb-open-feed')).toBeTruthy()
  })
  it('lead back to 4 but not to 3, show what is saved, and keep the list of what is left', async () => {
    draft(after([4, 5, 6]))
    const { rerender } = renderWithIntl(flow({ prefill, saved }))
    expect(screen.queryAllByRole('button', { name: ru.ui.back })).toHaveLength(0)
    fireEvent.click(at('onb-interest-ecology'))
    await press('onb-next')
    rerender(inIntl({ prefill, saved: { ...saved, interests: ['ecology'] } }))
    fireEvent.click(at('onb-signature-name'))
    await press('onb-next')
    expect(stored()).toMatchObject({ remaining: [6] })

    await back()
    expect(at('onb-signature-name').checked).toBe(true)
    await back()
    expect(at('onb-interest-ecology').checked).toBe(true)
    expect(stored()).toMatchObject({ remaining: [6] })
    await press('onb-skip') // «skip» leaves what is saved
    await press('onb-next')
    expect(at('onb-step-6')).toBeTruthy()
    await press('onb-next')
    expect(within(at('onb-done')).getByText(ru.categories.ecology)).toBeTruthy()
    expect(onboarding.saveInterests).toHaveBeenCalledTimes(1)
  })
  it('close the profile again when the reply to opening it was lost', async () => {
    draft(after([6]))
    privacy.setCommitteeVisibility.mockRejectedValueOnce(new TypeError('Failed to fetch'))
    renderWithIntl(flow({ prefill, saved: { ...saved, verified: true } }))
    fireEvent.click(at('onb-visibility-committees'))
    await press('onb-next')
    fireEvent.click(at('onb-visibility-school'))
    await press('onb-next')
    expect(privacy.setCommitteeVisibility.mock.calls).toEqual([[{ visible: true }], [{ visible: false }]])
    expect(at('onb-done')).toBeTruthy()
  })
  it('print the reason a pseudonym was refused', async () => {
    draft(after([5]))
    privacy.saveSignature.mockResolvedValue(refused('errors.pseudonym_banned', 'pseudonym'))
    renderWithIntl(flow({ prefill, saved }))
    await press('onb-next')
    expect(describedBy('onb-pseudonym')).toContain(ru.errors.pseudonym_banned)
  })
})

describe('the first question', () => {
  const note = () => screen.queryByTestId('onb-set-password')
  it.each([{ roleHint: 'student' }, {}] as const)('says that a password has to be set again (%o)', async (props) => {
    renderWithIntl(flow({ ...props, setPassword: true }))
    expect(note()?.textContent).toContain(ru.settings.changePassword)
  })
  it('says it once, and only when it is so', async () => {
    draft({ ...named, role: 'teacher', step: 1 })
    const { rerender } = renderWithIntl(flow({ roleHint: 'teacher', setPassword: true }))
    await press('onb-next')
    expect(at('onb-step-2')).toBeTruthy()
    expect(note()).toBeNull()
    rerender(inIntl({ roleHint: 'teacher' }))
    await back()
    expect(note()).toBeNull()
  })
})

it('«Назад» waits for an answer that is on its way', async () => {
  draft(studentDraft)
  let answer!: (reply: ActionResult<Completed>) => void
  onboarding.completeOnboarding.mockReturnValueOnce(new Promise((done) => (answer = done)))
  renderWithIntl(flow({ roleHint: 'student' }))
  await press('onb-next')
  await back()
  expect(at('onb-step-3')).toBeTruthy()
  await act(async () => answer({ ok: true, data: { verified: false } }))
  expect(at('onb-step-4')).toBeTruthy()
})

describe('a double tap', () => {
  it('meets no button until the new step has been there for half a second', async () => {
    vi.useFakeTimers()
    draft({ ...named, role: 'teacher', step: 3, displayName: 'А', schoolId: school.id })
    renderWithIntl(flow({ roleHint: 'teacher' }))
    const deaf = () => at('onb-next').closest('.pointer-events-none') !== null
    expect(deaf()).toBe(false)
    await press('onb-next')
    expect(deaf()).toBe(true)
    act(() => void vi.advanceTimersByTime(DOUBLE_TAP_MS - 1))
    expect(deaf()).toBe(true)
    act(() => void vi.advanceTimersByTime(1))
    expect(deaf()).toBe(false)
  })
})

describe('a committee member', () => {
  const member: Draft = { ...named, role: 'committee', step: 4, inviteCode: 'KOM-DEMO-0001', consent: false }

  it('moves from the facts to the heading of the rules, which have their own error', async () => {
    draft(member)
    renderWithIntl(flow({ roleHint: 'committee' }))
    await press('onb-next')
    expect(document.activeElement).toBe(screen.getByRole('heading', { level: 1 }))
    fireEvent.click(at('onb-consent'))
    await press('onb-next')
    expect(describedBy('onb-rules')).toContain(ru.onboarding.committee.rulesRequired)
    expect(at('onb-consent').getAttribute('aria-invalid')).toBeNull()
    expect(document.activeElement).toBe(at('onb-rules'))
    expect(problem()).toBeNull()
  })
  it('returns to the code when it has run out in the meantime', async () => {
    draft(member)
    onboarding.completeOnboarding.mockResolvedValue(refused('errors.invite_invalid'))
    renderWithIntl(flow({ roleHint: 'committee' }))
    await press('onb-next')
    fireEvent.click(at('onb-consent'))
    fireEvent.click(at('onb-rules'))
    await press('onb-next')
    expect(at('onb-step-1')).toBeTruthy()
    expect(at('onb-invite-code').getAttribute('aria-invalid')).toBe('true')
    expect(problem()?.getAttribute('role')).toBe('alert')
    expect(screen.queryByTestId('onb-institution')).toBeNull()
    expect(onboarding.checkInvite).not.toHaveBeenCalled()

    await press('onb-next') // the same code is asked again, not waved through
    await waitFor(() => expect(onboarding.checkInvite).toHaveBeenCalledTimes(1))
  })
  describe('types on while the code is checked', () => {
    const WRONG = 'KOM-DEMO-0002'
    const RIGHT = 'KOM-DEMO-0001'
    type Reply = Awaited<ReturnType<typeof onboarding.checkInvite>>
    const later = () => {
      let resolve!: (reply: Reply) => void
      onboarding.checkInvite.mockReturnValueOnce(new Promise<Reply>((r) => (resolve = r)))
      return (reply: Reply) => act(async () => resolve(reply))
    }
    const typed = (code: string) => act(async () => type('onb-invite-code', code))

    it('a refusal of the old code does not mark the new one', async () => {
      renderWithIntl(flow({ roleHint: 'committee' }))
      const [first, second] = [later(), later()]
      await typed(WRONG)
      await typed(RIGHT)
      await second({ ok: true, data: { institution: 'Demo University' } })
      await first(refused('errors.invite_invalid'))
      expect(problem()).toBeNull()
      expect(at('onb-institution')).toBeTruthy()
    })
    it('a code that is no longer complete is not waved through', async () => {
      renderWithIntl(flow({ roleHint: 'committee' }))
      const answer = later()
      await typed(RIGHT)
      await typed(RIGHT.slice(0, -1))
      await answer({ ok: true, data: { institution: 'Demo University' } })
      expect(screen.queryByTestId('onb-institution')).toBeNull()
    })
  })
  it('hears nothing about a code that is still being typed', () => {
    renderWithIntl(flow({ roleHint: 'committee' }))
    type('onb-invite-code', 'D')
    expect(problem()).toBeNull()
    expect(onboarding.checkInvite).not.toHaveBeenCalled()
  })
})

describe('other forms of the feature', () => {
  it('the school sheet opens empty again after a wrong code', async () => {
    onboarding.submitSchoolJoinCode.mockResolvedValue({ ok: true, data: { verified: false } })
    renderWithIntl(<ConfirmSchoolButton label="Подтвердить школу" />)
    await press('home-cta')
    type('confirm-school-code', 'ABCDEF')
    await act(async () => void fireEvent.submit(at('confirm-school-code').closest('form')!))
    expect(at('confirm-school-code').getAttribute('aria-invalid')).toBe('true')
    fireEvent.click(within(at('confirm-school-sheet')).getByText(ru.ui.cancel))
    await waitFor(() => expect(screen.queryByTestId('confirm-school-sheet')).toBeNull())
    await press('home-cta')
    expect(at('confirm-school-code').value).toBe('')
    expect(at('confirm-school-code').getAttribute('aria-invalid')).toBeNull()
  })
  it('the confirmed school leaves the focus on the page, though its button goes later than its sheet', async () => {
    onboarding.submitSchoolJoinCode.mockResolvedValue({ ok: true, data: { verified: true } })
    let refresh = () => {}
    function Home() {
      const [confirmed, setConfirmed] = useState(false)
      refresh = () => setConfirmed(true)
      return (
        <main>
          <h1>Привет</h1>
          {!confirmed && <ConfirmSchoolButton label="Подтвердить школу" />}
        </main>
      )
    }
    renderWithIntl(<Home />)
    await press('home-cta')
    type('confirm-school-code', 'ABCDEF')
    at('confirm-school-submit').focus()
    await act(async () => void fireEvent.submit(at('confirm-school-code').closest('form')!))
    await waitFor(() => expect(screen.queryByTestId('confirm-school-sheet')).toBeNull())
    await act(() => new Promise<void>((next) => requestAnimationFrame(() => next()))) // the sheet has cleaned up
    at('home-cta').focus() // what a browser does when a <dialog> closes; jsdom does not
    act(refresh)
    await waitFor(() => expect(document.activeElement).toBe(screen.getByText('Привет')))
  })
  it('two school sheets on one page have their own forms', () => {
    const idle = { open: true, onClose: () => {}, pending: false, run: async () => {} }
    renderWithIntl(
      <>
        <ConfirmSchoolSheet {...idle} />
        <ConfirmSchoolSheet {...idle} />
      </>,
    )
    const ids = [...document.querySelectorAll('form')].map((f) => f.id)
    expect(new Set(ids).size).toBe(2)
    const buttons = [...document.querySelectorAll<HTMLButtonElement>('button[type="submit"]')]
    expect(buttons.map((b) => b.form?.id)).toEqual(ids)
  })
  it('a fourth request to the school in a day waits until tomorrow', async () => {
    onboarding.reapplyTeacher.mockResolvedValue(refused('errors.rate_limited'))
    renderWithIntl(<ReapplyForm schools={[school]} schoolId={school.id} />)
    await act(async () => fireEvent.submit(document.querySelector('form')!))
    expect(document.body.textContent).toContain(ru.teacher.reapplyLimit)
  })
})
