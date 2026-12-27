import { act, fireEvent, screen, waitFor, within } from '@testing-library/react'
import { createTranslator } from 'next-intl'
import { useState, type ReactElement } from 'react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { Toaster, ToastProvider } from '@/components/ui/toast'
import type { ActionResult } from '@/lib/errors'
import type { FormError, GrantOptions, StudentDetails, StudentPage, StudentRow } from '@/features/admin/types'
import ru from '../../../messages/ru.json'
import { renderWithIntl } from '../render'

// Walkthrough fixes for the school hub and the admin pages, as the person sees them.
type Answer<T = undefined> = ActionResult<T> | { ok: false; error: FormError }
const ok: Answer = { ok: true, data: undefined }
const actions = {
  searchStudents: vi.fn<(input: { query: string; offset: number }) => Promise<Answer<StudentPage>>>(),
  openStudent: vi.fn<() => Promise<Answer<StudentDetails>>>(),
  upsertSchool: vi.fn<(input: unknown) => Promise<Answer>>(),
  createCommitteeInvite: vi.fn<(input: unknown) => Promise<Answer<{ code: string }>>>(),
  grantCoordinator: vi.fn(async () => ok),
  recordGuardianConsent: vi.fn(async () => ok),
  revokeCommitteeInvite: vi.fn(async () => ok),
  revokeCommitteeMember: vi.fn(async () => ok),
  verifyStudent: vi.fn(async () => ok),
  setTeacherStatus: vi.fn(async () => ok),
}
vi.mock('@/features/admin/actions', () => ({
  revokeCoordinator: async () => ok,
  setStudentGrade: async () => ok,
  ...actions,
}))
const decideStudent = vi.fn<(input: unknown) => Promise<Answer>>(async () => ok)
vi.mock('@/features/reviews/decide-student', () => ({ decideStudent }))
const translate = (namespace?: string) =>
  createTranslator({ locale: 'ru', messages: ru, namespace: namespace as never })
vi.mock('next-intl/server', () => ({
  getTranslations: async (ns?: string) => translate(ns),
  getLocale: async () => 'ru',
}))
const viewer = { id: 'u-1', role: 'committee', onboarded: true, displayName: 'Динара А.', avatarPreset: null }
let seen: Record<string, unknown> = viewer
vi.mock('@/lib/auth/viewer', () => ({ requireOnboarded: async () => seen, hasRole: () => true }))
vi.mock('@/features/admin/queries', () => ({
  getInvites: async () => ({
    invites: [
      { id: 'i-1', institution: 'Demo University', hint: '7K2M', left: 1, max: 1, expires: '—', status: 'active' },
    ],
    members: [{ id: 'm-1', name: 'Динара Абенова', institution: 'Test Institute', joined: '—', revoked: false }],
  }),
}))
vi.mock('next/navigation', async (original) => ({
  ...(await original<typeof import('next/navigation')>()),
  usePathname: () => '/admin/invites',
  useRouter: () => ({ back: () => {}, push: () => {} }),
}))

const { StudentDirectory } = await import('@/features/admin/components/student-directory')
const { StudentSheet } = await import('@/features/admin/components/student-sheet')
const { SchoolButton } = await import('@/features/admin/components/school-dialog')
const { InviteButton } = await import('@/features/admin/components/invite-dialog')
const { GrantButton } = await import('@/features/admin/components/grants')
const { ConsentButton } = await import('@/features/admin/components/consent')
const { ReasonButton } = await import('@/features/admin/components/reason-button')
const { PersonRow } = await import('@/features/admin/components/person-row')
const { default: InvitesPage } = await import('@/app/(app)/(admin)/admin/invites/page')
const { SeatRevoked } = await import('@/features/committee/components/seat-revoked')
const { StudentsView } = await import('@/features/admin/components/students-view')

const t = ru.admin
const tSchool = ru.teacher.school
const invalid = (...fields: string[]): { ok: false; error: FormError } => {
  const [first, ...more] = fields.map((field) => ({ key: 'errors.invalid_input', field }))
  return { ok: false, error: { ...first!, more } }
}
const student = (id: string, over: Partial<StudentRow> = {}): StudentRow => ({
  id,
  name: `Омарова ${id}`,
  displayName: `${id} О.`,
  preset: null,
  grade: 9,
  joined: '12 дек.',
  via: null,
  declined: null,
  consent: null,
  ...over,
})
const details: StudentDetails = {
  recordedBy: null,
  guardianName: 'Анна',
  guardianContact: '+7 701',
  grants: [],
  certificates: [],
}
const settle = () => act(async () => {})
/** The browser reports a closed <dialog> in a task of its own. */
const gone = (id: string) => waitFor(() => expect(screen.queryByTestId(id)).toBeNull())
const later = <T,>() => {
  let resolve!: (value: T) => void
  const promise = new Promise<T>((r) => (resolve = r))
  return { promise, resolve }
}

beforeEach(() => {
  vi.clearAllMocks()
  actions.openStudent.mockResolvedValue({ ok: true, data: details })
})

describe('«Все ученики»', () => {
  const first: StudentPage = { rows: [student('Дана'), student('Тимур')], more: false }
  const box = () => screen.getByTestId('school-search')
  /** Enter sends at once, without the 300 ms of waiting. */
  const type = (value: string) => {
    fireEvent.change(box(), { target: { value } })
    fireEvent.submit(box().closest('form')!)
  }
  const rows = () => screen.queryAllByTestId('school-directory-row').map((row) => row.dataset.id)
  const only = (...found: StudentRow[]) => ({ ok: true, data: { rows: found, more: false } }) as const

  it('ignores an answer that arrives after the field was cleared, or after a newer search', async () => {
    const slow = later<Answer<StudentPage>>()
    actions.searchStudents.mockReturnValueOnce(slow.promise)
    renderWithIntl(<StudentDirectory initial={first} />)
    type('Дана')
    type('')
    await act(async () => slow.resolve(only(student('Дана'))))
    expect(rows()).toEqual(['Дана', 'Тимур'])

    const [older, newer] = [later<Answer<StudentPage>>(), later<Answer<StudentPage>>()]
    actions.searchStudents.mockReturnValueOnce(older.promise).mockReturnValueOnce(newer.promise)
    type('Дана')
    type('Тимур')
    await act(async () => newer.resolve(only(student('Тимур'))))
    await act(async () => older.resolve(only(student('Дана'))))
    expect(rows()).toEqual(['Тимур'])
  })

  it('Enter repeats a search that failed, and only that', async () => {
    renderWithIntl(<StudentDirectory initial={first} />)
    const enter = () => act(async () => void fireEvent.submit(box().closest('form')!))
    actions.searchStudents.mockClear()
    actions.searchStudents.mockRejectedValueOnce(new Error('no network'))
    type('Дана')
    await settle()
    expect(rows()).toEqual(['Дана', 'Тимур'])
    actions.searchStudents.mockResolvedValueOnce(only(student('Дана')))
    await enter()
    expect(rows()).toEqual(['Дана'])
    await enter()
    expect(actions.searchStudents).toHaveBeenCalledTimes(2)
  })

  it('reads a search again when a decision elsewhere brings a new page', async () => {
    actions.searchStudents.mockResolvedValueOnce(only(student('Дана')))
    const { rerender } = renderWithIntl(<StudentDirectory initial={first} />)
    expect(actions.searchStudents).not.toHaveBeenCalled()
    type('Дана')
    await settle()
    expect(screen.getByTestId('school-directory-row').textContent).toContain(tSchool.waitingTag)
    actions.searchStudents.mockResolvedValueOnce(only(student('Дана', { via: 'staff' })))
    const { NextIntlClientProvider } = await import('next-intl')
    rerender(
      <NextIntlClientProvider locale="ru" messages={ru} timeZone="Asia/Almaty">
        <StudentDirectory initial={{ ...first }} />
      </NextIntlClientProvider>,
    )
    await settle()
    expect(actions.searchStudents).toHaveBeenLastCalledWith({ query: 'Дана', offset: 0 })
    expect(screen.getByTestId('school-directory-row').textContent).not.toContain(tSchool.waitingTag)
  })

  it('reads as many pages again as are on screen', async () => {
    const page = (from: number, more: boolean) =>
      ({ ok: true, data: { rows: [0, 1].map((i) => student(`s${from + i}`)), more } }) as const
    const start = { rows: page(0, true).data.rows, more: true }
    const { rerender } = renderWithIntl(<StudentDirectory initial={start} />)
    actions.searchStudents.mockImplementation(async ({ offset }) => page(offset, offset < 4))
    await act(async () => fireEvent.click(screen.getByTestId('school-more')))
    expect(rows()).toEqual(['s0', 's1', 's2', 's3'])
    actions.searchStudents.mockClear()
    const { NextIntlClientProvider } = await import('next-intl')
    rerender(
      <NextIntlClientProvider locale="ru" messages={ru} timeZone="Asia/Almaty">
        <StudentDirectory initial={{ ...start }} />
      </NextIntlClientProvider>,
    )
    await settle()
    expect(actions.searchStudents.mock.calls.map(([input]) => input.offset)).toEqual([0, 2])
    expect(rows()).toEqual(['s0', 's1', 's2', 's3'])
  })
})

describe('a student’s sheet', () => {
  const sheet = { open: true, onClose: () => {}, onAfterClose: () => {} }
  const consentOf = async (method: 'school_form' | 'adult_self') => {
    const row = student('Дана', { consent: { method, date: '24 декабря 2026 г.' } })
    const { unmount } = renderWithIntl(<StudentSheet student={row} sheet={sheet} />)
    await settle()
    const text = screen.getByTestId('student-consent').textContent
    unmount()
    return text
  }
  it('names the parent of a parent’s consent, never beside «Ученику уже 18»', async () => {
    expect(await consentOf('school_form')).toMatch(/Анна.*\+7 701/)
    expect(await consentOf('adult_self')).not.toMatch(/Анна|\+7 701/)
  })
})

it('the end of a membership leaves the focus in its section, though the list answers before the sheet has closed', async () => {
  const sheet = { open: true, onClose: () => {}, onAfterClose: () => {} }
  const confirmed = student('Дана', { via: 'join_code' })
  // With the exit motion on, as for most people
  vi.stubGlobal('matchMedia', () => ({ matches: true, addEventListener() {}, removeEventListener() {} }))
  let decided = () => {}
  function Page() {
    const [row, setRow] = useState(confirmed)
    decided = () => setRow(student('Дана', { declined: '24 дек.' }))
    return <StudentSheet student={row} sheet={sheet} />
  }
  renderWithIntl(<Page />)
  await settle()
  fireEvent.click(screen.getByTestId('student-revoke'))
  const yes = screen.getByTestId('confirm-sheet-confirm')
  yes.focus()
  await act(async () => void fireEvent.click(yes))
  expect(screen.getByTestId('confirm-sheet-confirm')).toBeTruthy() // still closing
  act(decided)
  await waitFor(() => expect(document.activeElement).toBe(screen.getByText(tSchool.membership)))
  vi.unstubAllGlobals()
})

describe('the school form', () => {
  const field = (name: string) => screen.getByTestId(`school-${name}`)
  const hint = (name: string) =>
    document.getElementById(field(name).getAttribute('aria-describedby')!.split(' ')[0]!)!.textContent
  const save = () => act(async () => void fireEvent.submit(screen.getByTestId('school-slug').closest('form')!))
  const marked = () =>
    ['nameRu', 'nameKk', 'slug', 'emailDomains'].filter((f) => field(f).getAttribute('aria-invalid') === 'true')

  it('shows the rules before and after the mistake, marks all wrong fields and lists them on top', async () => {
    renderWithIntl(<SchoolButton />)
    fireEvent.click(screen.getByTestId('admin-school-open'))
    expect([hint('nameRu'), hint('slug')]).toEqual([t.nameHint, t.schools.slugHint])
    const answer = invalid('nameRu', 'slug')
    answer.error.more!.push({ key: 'admin.schools.publicDomain', field: 'emailDomains' })
    actions.upsertSchool.mockResolvedValueOnce(answer)
    await save()
    expect(marked()).toEqual(['nameRu', 'slug', 'emailDomains'])
    expect([hint('nameRu'), hint('slug')]).toEqual([t.nameHint, t.schools.slugHint])
    expect(hint('emailDomains')).toBe(t.schools.publicDomain)
    expect(document.activeElement).toBe(field('nameRu'))
    const links = () => within(screen.getByTestId('error-summary')).getAllByRole('link', { hidden: true })
    expect(links().map((a) => a.textContent)).toEqual([
      t.schools.fields.nameRu,
      t.schools.fields.slug,
      t.schools.fields.emailDomains,
    ])
    for (const a of links()) expect(document.querySelector(a.getAttribute('href')!)).toBeInstanceOf(HTMLInputElement)

    fireEvent.change(field('nameRu'), { target: { value: 'Лицей' } })
    expect(marked()).toEqual(['slug', 'emailDomains'])
    expect(links()).toHaveLength(3) // the form does not jump while somebody types
    actions.upsertSchool.mockResolvedValueOnce({ ok: false, error: { key: 'admin.schools.slugTaken', field: 'slug' } })
    await save()
    expect(marked()).toEqual(['slug'])
    expect(hint('slug')).toBe(t.schools.slugTaken)
    expect(links()).toHaveLength(1)

    fireEvent.change(field('slug'), { target: { value: 'licey' } })
    actions.upsertSchool.mockRejectedValueOnce(new Error('no network'))
    await save()
    expect(screen.queryByTestId('error-summary')).toBeNull() // nothing is known to be wrong any more
  })
})

describe('the invite form', () => {
  const field = (name: string) => screen.getByTestId(`invite-${name}`)
  const text = (name: string) => document.getElementById(field(name).getAttribute('aria-describedby')!)!.textContent
  const submit = () => act(async () => void fireEvent.submit(field('institution').closest('form')!))

  it('says the limits in the hint and in the error', async () => {
    renderWithIntl(<InviteButton />)
    fireEvent.click(screen.getByTestId('admin-invite-create'))
    const limits = [t.nameHint, t.invites.usesHint, t.invites.daysHint]
    const texts = () => ['institution', 'maxUses', 'validDays'].map(text)
    expect(texts()).toEqual(limits)
    actions.createCommitteeInvite.mockResolvedValueOnce(invalid('maxUses', 'validDays'))
    await submit()
    expect(texts()).toEqual(limits)
    expect([field('maxUses'), field('validDays')].map((f) => f.getAttribute('aria-invalid'))).toEqual(['true', 'true'])
    expect(document.activeElement).toBe(field('maxUses'))
  })

  it('shows the code once, after the form', async () => {
    renderWithIntl(<InviteButton />)
    const open = screen.getByTestId('admin-invite-create')
    fireEvent.click(open)
    actions.createCommitteeInvite.mockResolvedValueOnce({ ok: true, data: { code: 'KOM-AAAA-BBBB' } })
    await submit()
    expect((await screen.findByTestId('admin-invite-code')).textContent).toBe('KOM-AAAA-BBBB')
    expect(screen.queryByTestId('admin-invite-form')).toBeNull() // closed first: the focus belongs to the button
    fireEvent.click(screen.getByTestId('admin-invite-done'))
    await gone('admin-invite-code')
    fireEvent.click(open)
    fireEvent.click(within(screen.getByTestId('admin-invite-form')).getByText(ru.ui.cancel))
    await gone('admin-invite-form')
    expect(screen.queryByTestId('admin-invite-code')).toBeNull()
  })
})

it('a coordinator’s end without a time marks the time', async () => {
  const options: GrantOptions = {
    students: [{ id: 's-1', name: 'Омарова Дана', grade: 9 }],
    schoolUntil: '2027-05-31T',
    initiatives: [],
    campaigns: [],
  }
  renderWithIntl(<GrantButton options={options} />)
  fireEvent.click(screen.getByTestId('grant-open'))
  fireEvent.submit(screen.getByTestId('grant-note').closest('form')!)
  const until = screen.getByTestId('grant-until')
  expect(within(until).getByLabelText(tSchool.time).getAttribute('aria-invalid')).toBe('true')
  expect(within(until).getByLabelText(tSchool.until).getAttribute('aria-invalid')).toBeNull()
  expect(actions.grantCoordinator).not.toHaveBeenCalled()
})

it.each([
  [
    'consent',
    <ConsentButton key="c" student={{ id: 's-1', name: 'Омарова Дана' }} />,
    { open: 'school-consent-open', field: 'consent-received', save: 'consent-save', sheet: 'consent-sheet' },
  ],
  [
    'rejection',
    <ReasonButton key="r" userId="t-1" status="rejected" />,
    { open: 'school-teacher-rejected', field: 'reason-text', save: 'reason-save', sheet: 'reason-sheet' },
  ],
])('the %s button that leaves later hands the focus to its section', async (_, button, id) => {
  let leave = () => {}
  function Section() {
    const [there, setThere] = useState(true)
    leave = () => setThere(false)
    return (
      <section>
        <h3>Согласие</h3>
        {there && button}
      </section>
    )
  }
  renderWithIntl(<Section />)
  const open = screen.getByTestId(id.open)
  fireEvent.click(open)
  const field = screen.getByTestId(id.field)
  if (field.matches('textarea')) fireEvent.change(field, { target: { value: 'Нет в списке' } })
  else fireEvent.click(field)
  screen.getByTestId(id.save).focus()
  await act(async () => void fireEvent.submit(field.closest('form')!))
  await gone(id.sheet)
  await act(() => new Promise<void>((next) => requestAnimationFrame(() => next()))) // the sheet's own clean-up is over
  open.focus() // what a browser does when a <dialog> closes; jsdom does not
  act(leave) // the list has read the student again
  await waitFor(() => expect(document.activeElement).toBe(screen.getByText('Согласие')))
})

describe('/admin/invites', () => {
  it('says whose access and which code is about to end', async () => {
    seen = { ...viewer, isAdmin: true }
    renderWithIntl((await InvitesPage()) as ReactElement)
    fireEvent.click(screen.getByTestId('admin-invite-revoke'))
    const sheet = () => screen.getByTestId('confirm-sheet-confirm').closest('dialog')!
    expect(sheet().textContent).toMatch(/Demo University.*7K2M/)
    expect(sheet().closest('section')!.querySelector('h2')!.textContent).toBe(t.invites.codes)
    fireEvent.click(screen.getByTestId('confirm-sheet-cancel'))
    await gone('confirm-sheet-confirm')
    fireEvent.click(screen.getByTestId('admin-member-revoke'))
    expect(sheet().textContent).toMatch(/Динара Абенова.*Test Institute/)
  })
})

it('the closed committee screen leads out of /committee', async () => {
  const closed = (await SeatRevoked()) as ReactElement<{ action: { href: string } }>
  expect(closed.props.action.href).toBe('/explore')
})

describe('students who wait on the page of the school', () => {
  const show = () =>
    renderWithIntl(
      <ToastProvider>
        <StudentsView
          waiting={{ rows: [student('Дана')], count: 1 }}
          consent={{ rows: [], count: 0 }}
          all={{ rows: [], more: false }}
        />
        <Toaster />
      </ToastProvider>,
    )
  const decline = async () => {
    fireEvent.click(screen.getByTestId('school-student-not-ours'))
    fireEvent.click(await screen.findByTestId('confirm-sheet-confirm'))
    await settle()
  }

  it('asks whether there is still something to decide, like the inbox', async () => {
    show()
    await act(async () => void fireEvent.click(screen.getByTestId('school-student-confirm')))
    expect(decideStudent).toHaveBeenLastCalledWith({ userId: 'Дана', verified: true })
    expect(screen.getByTestId('toast').textContent).toContain(tSchool.studentConfirmed)
    await decline()
    expect(decideStudent).toHaveBeenLastCalledWith({ userId: 'Дана', verified: false })
    expect(actions.verifyStudent).not.toHaveBeenCalled()
  })

  it('somebody was faster: the question closes and the page says it', async () => {
    decideStudent.mockResolvedValueOnce({ ok: false, error: { key: 'admin.alreadyDecided' } })
    show()
    await decline()
    await gone('confirm-sheet-confirm')
    expect(screen.getByTestId('toast').textContent).toContain(t.alreadyDecided)
  })

  it('another failure stays in the question, to try again', async () => {
    decideStudent.mockResolvedValueOnce({ ok: false, error: { key: 'errors.generic' } })
    show()
    await decline()
    expect(screen.getByRole('dialog').textContent).toContain(ru.errors.generic)
  })
})

it('a long name wraps instead of widening the page', () => {
  renderWithIntl(<PersonRow id="p" name="Оченьдлиннаяфамилия" preset={null} meta="Имя О." />)
  expect(screen.getByText('Оченьдлиннаяфамилия').parentElement!.className).toContain('wrap-anywhere')
})
