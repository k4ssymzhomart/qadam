import { act, fireEvent, screen } from '@testing-library/react'
import type { ComponentProps } from 'react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { FinishProfileCard } from '@/features/onboarding/components/finish-profile-card'
import { afterStep3, writeDraft } from '@/features/onboarding/draft'
import type { ActionResult } from '@/lib/errors'
import { renderWithIntl } from '../render'

// P6-S21: /go asks for a name and a grade only. Home offers the rest to such an account, once on a device.
const fake = vi.hoisted(() => ({ replace: vi.fn(), track: vi.fn(async () => {}) }))
const done = vi.fn(async (): Promise<ActionResult> => ({ ok: true, data: undefined }))
vi.mock('next/navigation', async (original) => ({
  ...(await original<object>()),
  usePathname: () => '/onboarding',
  useRouter: () => ({ replace: fake.replace, push: () => {}, back: () => {}, refresh: () => {} }),
}))
vi.mock('@/features/onboarding/actions', () => ({
  completeOnboarding: vi.fn(),
  checkInvite: vi.fn(),
  saveInterests: done,
  submitSchoolJoinCode: vi.fn(),
  reapplyTeacher: vi.fn(),
}))
vi.mock('@/features/privacy/actions', () => ({
  saveSignature: done,
  setCommitteeVisibility: done,
  requestGuardianConsent: done,
}))
vi.mock('@/features/profile/actions', () => ({ setLocale: vi.fn() }))
vi.mock('@/features/analytics/actions', () => ({ trackClientEvent: fake.track }))
const { OnboardingFlow } = await import('@/features/onboarding/components/onboarding-flow')

const KEY = 'qadam:onb:v1'
type Saved = NonNullable<ComponentProps<typeof OnboardingFlow>['saved']>
const launched: Saved = {
  grade: 9,
  schoolName: 'BINOM',
  verified: false,
  interests: [],
  signature: 'pseudonym',
  committees: false,
  launch: true,
}
const openFlow = (saved: Saved) =>
  renderWithIntl(
    <main>
      <OnboardingFlow
        schools={[]}
        prefill={{ firstName: 'Аружан', lastName: 'Сейткали', pseudonym: 'qadam-ab12c' }}
        saved={saved}
        terms={null}
        privacy={null}
      />
    </main>,
  )
const card = () => screen.queryByTestId('finish-profile-card')

beforeEach(() => {
  vi.clearAllMocks()
  localStorage.clear()
  vi.stubGlobal('scrollTo', () => {})
  return () => vi.useRealTimers()
})

describe('«Закончи профиль — 30 секунд»', () => {
  it('is there for an account of the launch, and leads to the questions', () => {
    renderWithIntl(<FinishProfileCard fromLaunch />)
    expect(card()!.textContent).toContain('Закончи профиль — 30 секунд')
    expect(screen.getByTestId('finish-profile').getAttribute('href')).toBe('/onboarding')
  })

  it('is not there for others, unless this device holds open questions', () => {
    const { unmount } = renderWithIntl(<FinishProfileCard fromLaunch={false} />)
    expect(card()).toBeNull()
    unmount()
    writeDraft(afterStep3(9))
    renderWithIntl(<FinishProfileCard fromLaunch={false} />)
    expect(card()).toBeTruthy()
  })

  it('is gone once the questions were asked; signing out forgets that with every other `qadam:` key', () => {
    writeDraft(null, true)
    expect(KEY.startsWith('qadam:')).toBe(true)
    renderWithIntl(<FinishProfileCard fromLaunch />)
    expect(card()).toBeNull()
  })
})

describe('/onboarding for an account of the launch', () => {
  it('begins with the first question that /go left out, and skipping counts as asked', async () => {
    vi.useFakeTimers()
    openFlow(launched)
    expect(JSON.parse(localStorage.getItem(KEY)!).remaining).toEqual([4, 5, 6])
    for (const [step, button] of [
      [4, 'onb-skip'],
      [5, 'onb-next'],
      [6, 'onb-next'],
    ] as const) {
      expect(screen.getByTestId(`onb-step-${step}`)).toBeTruthy()
      await act(async () => void vi.advanceTimersByTime(1_000)) // a tap that was meant for the screen before does not count
      await act(async () => fireEvent.click(screen.getByTestId(button)))
    }
    expect(screen.getByTestId('onb-done')).toBeTruthy()
    expect(localStorage.getItem(KEY)).toBe('asked')
    renderWithIntl(<FinishProfileCard fromLaunch />)
    expect(card()).toBeNull()
    expect(fake.track).toHaveBeenCalledWith(
      'onboarding_completed',
      expect.objectContaining({ variant: 'launch', skipped_steps: 1 }),
      expect.anything(),
    )
  })

  it.each<[string, Saved, string | null]>([
    ['with interests', { ...launched, interests: ['ecology'] as Saved['interests'] }, null],
    ['that was asked here before', launched, 'asked'],
    ['of the ordinary sign-up', { ...launched, launch: false }, null],
  ])('an account %s is sent on', async (_, saved, device) => {
    if (device) localStorage.setItem(KEY, device)
    openFlow(saved)
    await act(async () => {})
    expect(fake.replace).toHaveBeenCalledTimes(1)
    expect(screen.queryByTestId('onb-step-4')).toBeNull()
  })
})
