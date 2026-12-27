import { act, fireEvent, screen, within } from '@testing-library/react'
import type { ComponentProps } from 'react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import ru from '../../../messages/ru.json'
import { renderWithIntl } from '../render'

// /me and /me/settings: what the sheets send, which field they mark and where the keyboard goes on.
type Result = { ok: true; data?: unknown } | { ok: false; error: { key: string; field?: string } }
const answer = () => vi.fn<(input?: unknown) => Promise<Result>>(async () => ({ ok: true }))
const privacy = {
  saveSignature: answer(),
  savePseudonym: answer(),
  setCommitteeVisibility: answer(),
  requestGuardianConsent: answer(),
  exportMyData: answer(),
  requestAccountDeletion: answer(),
}
const profile = { updateLegalName: answer(), updateTeacherCard: answer(), updateSkills: answer() }
const router = { refresh: vi.fn(), replace: vi.fn() }

vi.mock('next/navigation', () => ({ useRouter: () => router, unstable_rethrow: () => {} }))
vi.mock('@/features/privacy/actions', () => privacy)
vi.mock('@/features/profile/actions', () => profile)
const updatePassword = answer()
vi.mock('@/features/auth/actions', () => ({ updatePassword }))
vi.mock('@/features/auth/components/sign-out-rows', () => ({
  leave: vi.fn(),
  SignOutRow: () => null,
  SignOutEverywhereRow: () => null,
}))

const { PrivacySection } = await import('@/features/privacy/components/privacy-section')
const { DataSection } = await import('@/features/privacy/components/data-section')
const { AccountSection } = await import('@/features/profile/components/account-section')
const { SkillsEditor } = await import('@/features/profile/components/skills-editor')

const id = <T extends HTMLElement>(testId: string) => screen.getByTestId<T>(testId)
const row = (testId: string) => within(id(testId)).getByRole('button')
const click = (el: HTMLElement) => act(async () => void fireEvent.click(el))
const type = (testId: string, value: string) => fireEvent.change(id(testId), { target: { value } })

beforeEach(() => {
  vi.clearAllMocks()
  for (const f of [...Object.values(privacy), ...Object.values(profile)]) f.mockResolvedValue({ ok: true })
})

const privacySection = (props: Partial<ComponentProps<typeof PrivacySection>> = {}) =>
  renderWithIntl(
    <PrivacySection
      displayName="Аружан С."
      signature="anonymous"
      pseudonym="qadam-ab12c"
      grade={10}
      committeeVisible={false}
      consentDate={null}
      {...props}
    />,
  )

describe('signature and pseudonym', () => {
  it('the row «Псевдоним» edits only the pseudonym', async () => {
    privacySection()
    await click(row('settings-pseudonym'))
    expect(screen.queryByRole('radio')).toBeNull()
    type('onb-pseudonym', 'Мандарин')
    await click(id('settings-signature-save'))
    expect(privacy.savePseudonym).toHaveBeenCalledExactlyOnceWith({ pseudonym: 'Мандарин' })
    expect(privacy.saveSignature).not.toHaveBeenCalled()
  })
  it('the row «Подпись работ» starts on the saved choice and sends only the choice', async () => {
    privacySection()
    await click(row('settings-signature'))
    expect(id<HTMLInputElement>('onb-signature-anonymous').checked).toBe(true)
    expect(screen.queryByTestId('onb-pseudonym')).toBeNull()
    await click(id('onb-signature-name'))
    await click(id('settings-signature-save'))
    expect(privacy.saveSignature).toHaveBeenCalledExactlyOnceWith({ display: 'name' })
  })
  it('prints the rule the pseudonym broke at the field and focuses it', async () => {
    privacy.savePseudonym.mockResolvedValue({
      ok: false,
      error: { key: 'privacy.pseudonymRules', field: 'pseudonym' },
    })
    privacySection()
    await click(row('settings-pseudonym'))
    type('onb-pseudonym', 'ab')
    await click(id('settings-signature-save'))
    expect(screen.getByText(ru.privacy.pseudonymRules)).toBeTruthy()
    expect(id('onb-pseudonym').getAttribute('aria-invalid')).toBe('true')
    expect(document.activeElement).toBe(id('onb-pseudonym'))
  })
})

describe('the committee rows (P5-S19)', () => {
  const ROWS = { 'settings-committee-preview': 'committee-preview', 'settings-profile-views': 'profile-views' }
  it.each([9, 11])('grade %s has both, and each leads to its sheet', (grade) => {
    privacySection({ grade })
    for (const [testId, sheet] of Object.entries(ROWS))
      expect(within(id(testId)).getByRole('link').getAttribute('href')).toBe(`/me?sheet=${sheet}`)
  })
  it.each([5, 8, null])('grade %s has neither', (grade) => {
    privacySection({ grade })
    for (const testId of Object.keys(ROWS)) expect(screen.queryByTestId(testId)).toBeNull()
  })
})

describe('the committee switch', () => {
  it('keeps the focus while it saves and ignores a second tap', async () => {
    let settle: (result: Result) => void = () => {}
    privacy.setCommitteeVisibility.mockReturnValue(new Promise((resolve) => (settle = resolve)))
    privacySection()
    const toggle = id<HTMLButtonElement>('settings-committee-toggle')
    toggle.focus()
    await click(toggle)
    expect(toggle.disabled).toBe(false)
    expect(toggle.getAttribute('aria-disabled')).toBe('true')
    await click(toggle)
    expect(privacy.setCommitteeVisibility).toHaveBeenCalledOnce()
    await act(async () => settle({ ok: true }))
    expect(toggle.getAttribute('aria-checked')).toBe('true')
    expect(toggle.getAttribute('aria-disabled')).toBeNull()
    expect(document.activeElement).toBe(toggle)
    expect(router.refresh).toHaveBeenCalledOnce() // the note under «Имя» depends on it
  })
  it('speaks to a student when the parent or the school is missing', async () => {
    privacySection()
    privacy.setCommitteeVisibility.mockResolvedValueOnce({
      ok: false,
      error: { key: 'errors.guardian_consent_required' },
    })
    await click(id('settings-committee-toggle'))
    expect(screen.getByText(ru.privacy.needConsent)).toBeTruthy()
    privacy.setCommitteeVisibility.mockResolvedValueOnce({ ok: false, error: { key: 'errors.only_verified_students' } })
    await click(id('settings-committee-toggle'))
    expect(screen.getByText(ru.privacy.visibility.verifyFirst)).toBeTruthy()
  })
})

describe('my data', () => {
  it('a double tap asks for one file', async () => {
    let settle: (result: Result) => void = () => {}
    privacy.exportMyData.mockReturnValue(new Promise((resolve) => (settle = resolve)))
    renderWithIntl(<DataSection today="2026-12-24" student canDelete />)
    const button = row('settings-export')
    // One batch, so the second tap comes before any re-render
    await act(async () => {
      button.click()
      button.click()
    })
    expect(privacy.exportMyData).toHaveBeenCalledOnce()
    await act(async () => settle({ ok: false, error: { key: 'errors.rate_limited' } }))
    await click(button) // and it works again afterwards
    expect(privacy.exportMyData).toHaveBeenCalledTimes(2)
  })
  it('offers the deletion only to those who may ask for it', () => {
    const { unmount } = renderWithIntl(<DataSection today="2026-12-24" student={false} canDelete={false} />)
    expect(screen.queryByTestId('settings-delete')).toBeNull()
    unmount()
    renderWithIntl(<DataSection today="2026-12-24" student canDelete />)
    expect(id('settings-delete')).toBeTruthy()
  })
})

const account = (props: Partial<ComponentProps<typeof AccountSection>> = {}) =>
  renderWithIntl(
    <AccountSection
      kind="student"
      onboarded
      displayName="Аружан С."
      name={{ firstName: 'Аружан', lastName: 'Сейткали', patronymic: '' }}
      staffTitle=""
      subjects={[]}
      committeeVisible={false}
      email={null}
      place={null}
      passwordOpen={false}
      {...props}
    />,
  )

describe('the name sheet', () => {
  it.each([
    ['a student', {}, ru.settings.nameHint],
    ['a student shown to committees', { committeeVisible: true }, ru.settings.nameHintCommittees],
    ['a teacher', { kind: 'teacher' }, ru.settings.nameHint],
    ['a committee member or an admin', { kind: 'other' }, ru.settings.nameHintOthers],
  ] as const)('tells %s who reads the surname', async (_, props, text) => {
    account(props)
    await click(row('settings-name'))
    expect(screen.getByText(text)).toBeTruthy()
  })
  it('marks the empty field and says what is missing', async () => {
    profile.updateLegalName.mockResolvedValue({ ok: false, error: { key: 'errors.invalid_input', field: 'lastName' } })
    account()
    await click(row('settings-name'))
    type('settings-family-name', ' ')
    await click(id('settings-name-save'))
    expect(screen.getByText(ru.errors.name_required)).toBeTruthy()
    expect(id('settings-family-name').getAttribute('aria-invalid')).toBe('true')
    expect(id('settings-given-name').getAttribute('aria-invalid')).toBeNull()
    expect(document.activeElement).toBe(id('settings-family-name'))
    type('settings-family-name', 'С')
    expect(screen.queryByText(ru.errors.name_required)).toBeNull()
  })
})

it('a refused password is not marked any more once somebody types', async () => {
  updatePassword.mockResolvedValue({ ok: false, error: { key: 'auth.errors.weak_password', field: 'password' } })
  account()
  await click(row('settings-password'))
  type('settings-new-password', 'short')
  await click(id('settings-password-save'))
  expect(id('settings-new-password').getAttribute('aria-invalid')).toBe('true')
  type('settings-new-password', 'long enough')
  expect(id('settings-new-password').getAttribute('aria-invalid')).toBeNull()
})

describe('the teacher card', () => {
  it('says what is missing in the form of address, until somebody types', async () => {
    profile.updateTeacherCard.mockResolvedValue({
      ok: false,
      error: { key: 'errors.invalid_input', field: 'displayName' },
    })
    account({ kind: 'teacher', displayName: 'Гүлнара апай' })
    await click(row('settings-teacher-card'))
    type('settings-address', ' ')
    await click(id('settings-card-save'))
    expect(screen.getByText(ru.onboarding.teacher.addressRequired)).toBeTruthy()
    type('settings-address', 'Г')
    expect(id('settings-address').getAttribute('aria-invalid')).toBeNull()
  })
})

describe('skills', () => {
  const hint = ru.profile.skillHint.replace('{max}', '15')
  const open = async (skills: string[]) => {
    renderWithIntl(<SkillsEditor skills={skills} />)
    await click(id('me-skills-add'))
  }
  it.each(['skills-add', 'skills-save'])('%s refuses one letter instead of dropping it', async (button) => {
    await open([])
    type('skills-input', 'C')
    const submit = id(button)
    if (button === 'skills-add') fireEvent.submit(submit.closest('form')!)
    else await click(submit)
    expect(id('skills-input').getAttribute('aria-invalid')).toBe('true')
    expect(screen.getByText(hint)).toBeTruthy()
    expect(document.activeElement).toBe(id('skills-input'))
    expect(profile.updateSkills).not.toHaveBeenCalled()
    type('skills-input', 'C+')
    expect(id('skills-input').getAttribute('aria-invalid')).toBeNull()
    await click(id('skills-save'))
    expect(profile.updateSkills).toHaveBeenCalledExactlyOnceWith({ skills: ['c+'] })
  })
  const remove = (name: string) =>
    screen.queryByRole('button', { name: ru.profile.removeSkill.replace('{name}', name) })
  it('names the chip by what it does; the focus goes on to its neighbour, not to the field and its keyboard', async () => {
    await open(['c++', 'дизайн', 'фото'])
    await click(remove('дизайн')!)
    expect(remove('дизайн')).toBeNull()
    expect(document.activeElement).toBe(remove('фото'))
    await click(remove('фото')!)
    expect(document.activeElement).toBe(remove('c++'))
    await click(remove('c++')!)
    expect(document.activeElement).toBe(id('skills-add'))
  })
  it('keeps the focus in the field when the 15th skill fills the list', async () => {
    await open(Array.from({ length: 14 }, (_, i) => `skill ${i}`))
    const field = id<HTMLInputElement>('skills-input')
    type('skills-input', 'фото')
    id('skills-add').focus()
    await act(async () => void fireEvent.submit(field.closest('form')!))
    expect(id<HTMLButtonElement>('skills-add').disabled).toBe(true)
    expect(field.readOnly).toBe(true)
    expect(document.activeElement).toBe(field)
  })
  it('«Добавить» opens a dialog and is not a switch', () => {
    renderWithIntl(<SkillsEditor skills={[]} />)
    expect(id('me-skills-add').getAttribute('aria-haspopup')).toBe('dialog')
    expect(id('me-skills-add').hasAttribute('aria-pressed')).toBe(false)
  })
})
