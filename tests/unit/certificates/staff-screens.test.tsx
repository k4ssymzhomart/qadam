import { act, fireEvent, screen, waitFor, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { AttendanceBoardData, AttendanceRowData } from '@/features/attendance/types'
import type { StudentDetails, StudentRow } from '@/features/admin/types'
import type { StaffCertificate } from '@/features/certificates/staff-types'
import type { TeacherInbox } from '@/features/reviews/types'
import ru from '../../../messages/ru.json'
import { textOf } from '../p3/text-of'
import { award, by, certificate, maybe, press, quietDesktop, type, withToasts } from './staff'

// The certificates inside other screens of the staff: the confirmed list of an action, the inbox, the sheet of a student
// (P7-S5, S6; P7 §0 item 15).
const openStudent = vi.fn<(input: { userId: string }) => Promise<{ ok: true; data: StudentDetails }>>()
const issueAward = vi.fn(async () => ({ ok: true, data: { code: 'QDM-CYGR-9JPK' } }))
vi.mock('@/features/admin/actions', () => ({
  openStudent,
  verifyStudent: vi.fn(),
  setStudentGrade: vi.fn(),
  recordGuardianConsent: vi.fn(),
  revokeCoordinator: vi.fn(),
  grantCoordinator: vi.fn(),
}))
vi.mock('@/features/certificates/actions', () => ({ issueAward }))
vi.mock('@/features/reviews/decide-student', () => ({}))
vi.mock('@/features/attendance/actions', () => ({}))
vi.mock('@/features/attendance/components/mark-call', () => ({}))
vi.mock('@/features/volunteer/actions', () => ({}))
vi.mock('@/features/analytics/actions', () => ({}))
vi.mock('@/lib/supabase/client', () => ({ createClient: () => ({}) }))
vi.mock('barcode-detector/ponyfill', () => ({}))
vi.mock('next/navigation', async (original) => ({
  ...(await original<object>()),
  useRouter: () => ({ push: vi.fn(), refresh: vi.fn(), back: vi.fn() }),
  usePathname: () => '/teacher',
  useSearchParams: () => new URLSearchParams('seg=list'),
}))
const { AttendanceBoard } = await import('@/features/attendance/components/attendance-board')
const { AttendanceTable } = await import('@/features/attendance/components/attendance-table')
const { Inbox } = await import('@/features/reviews/components/inbox')
const { StudentSheet } = await import('@/features/admin/components/student-sheet')

const s = ru.certificates.staff
const NOTHING = { revoke: false, reissue: false, reinstate: false }
const HOURS = ru.attendance.board.changeHours

beforeEach(() => {
  vi.clearAllMocks()
  quietDesktop()
  window.scrollTo = () => {}
})
afterEach(() => vi.restoreAllMocks())

describe('the confirmed list of an action', () => {
  const person = (n: number, over: Partial<AttendanceRowData> = {}): AttendanceRowData => ({
    signupId: `s-${n}`,
    userId: `u-${n}`,
    name: `Ученик ${n}`,
    gradeLabel: '9 класс',
    avatarPreset: null,
    status: 'attended',
    markedAtLabel: '10:02',
    hours: 2,
    hoursChanged: false,
    confirmed: true,
    dispute: null,
    ...over,
  })
  const board = (over: Partial<AttendanceBoardData> = {}): AttendanceBoardData => ({
    initiativeId: 'i-1',
    title: 'Чистый двор',
    dateLabel: '27 декабря, 10:00–13:00',
    status: 'completed',
    startsAt: new Date(Date.now() - 18_000_000).toISOString(),
    endsAt: new Date(Date.now() - 7_200_000).toISOString(),
    capacity: 10,
    registered: 2,
    hoursAwarded: 2,
    rows: [person(1), person(2)],
    queue: [],
    window: 'closed',
    ended: true,
    signupClosed: true,
    signupClosesAt: new Date(Date.now() - 18_000_000).toISOString(),
    unconfirmed: 0,
    certificatesIssued: 2,
    mode: 'curator',
    canAdjust: true,
    ...over,
  })
  const show = (certificates?: Record<string, StaffCertificate>, over?: Partial<AttendanceBoardData>) =>
    withToasts(<AttendanceBoard data={board(over)} grants={[]} students={[]} certificates={certificates} />)
  const row = (n: number) => document.querySelector<HTMLElement>(`[data-id="s-${n}"]`)!
  const offered = async (n: number) => {
    await act(async () => void fireEvent.click(within(row(n)).getByTestId('certificate-menu')))
    return screen.getAllByRole('menuitem').map(textOf)
  }

  it('a valid certificate is corrected as a whole, so «Изменить часы» is gone from that row', async () => {
    show({ 's-1': certificate(), 's-2': certificate({ code: 'QDM-AAAA-0002' }) })
    expect(await offered(1)).toEqual([s.openVerify, s.reissue, s.revoke])
    expect(within(row(1)).getByTestId('certificate-menu').getAttribute('aria-label')).toBe('Действия: Ученик 1')
    expect(maybe('attendance-row-menu')).toBeNull()
  })

  it('a revoked one says so, and the hours can be changed on their own again', async () => {
    show({
      's-1': certificate({ revoked: true, can: { ...NOTHING, reinstate: true } }),
      's-2': certificate({ code: 'QDM-AAAA-0002' }),
    })
    expect(await offered(1)).toEqual([s.openVerify, HOURS, s.reinstate])
    expect(textOf(row(1))).toContain(s.revokedToast)
    expect(textOf(row(2))).not.toContain(s.revokedToast)
  })

  it('after the week a revoked row has no hours to change either', async () => {
    show({ 's-1': certificate({ revoked: true, can: NOTHING }) }, { canAdjust: false })
    expect(await offered(1)).toEqual([s.openVerify])
  })

  it('a row without a certificate keeps the menu of phase 3', async () => {
    show({ 's-1': certificate() })
    expect(within(row(2)).queryByTestId('certificate-menu')).toBeNull()
    await act(async () => void fireEvent.click(within(row(2)).getByTestId('attendance-row-menu')))
    expect(screen.getAllByRole('menuitem').map(textOf)).toEqual([HOURS])
  })

  it('the table for wide screens has the same menu, also when there is nothing else to choose', () => {
    withToasts(
      <AttendanceTable
        rows={[
          { row: person(1), onToggle: vi.fn(), certificate: certificate({ revoked: true, can: NOTHING }) },
          { row: person(2), onToggle: vi.fn() },
        ]}
      />,
    )
    const rows = screen.getAllByRole('row').slice(1)
    expect(rows.map((one) => within(one).queryAllByTestId('certificate-menu').length)).toEqual([1, 0])
    expect(textOf(rows[0])).toContain(s.revokedToast)
  })
})

describe('the inbox of a teacher', () => {
  const inbox = (over: Partial<TeacherInbox> = {}): TeacherInbox => ({
    sections: [],
    primary: { kind: 'create', href: '/teacher/initiatives/new' },
    students: [],
    stats: { participants: 12, works: 4, hours: 2.5 },
    firstRun: false,
    ...over,
  })
  it.each([false, true])('always has «Выдать награду», also when nothing waits (first time: %s)', async (firstRun) => {
    withToasts(<Inbox inbox={inbox({ firstRun })} consent={0} isSchoolAdmin={false} awards={[award()]} />)
    expect(textOf(by('award-open'))).toBe(s.award)
    await act(async () => void fireEvent.click(within(by('award-open')).getByRole('button')))
    expect(within(by('award-mine')).getAllByTestId('staff-certificate')).toHaveLength(1)
  })
})

describe('the sheet of a student', () => {
  const student = (over: Partial<StudentRow> = {}): StudentRow => ({
    id: 'u-1',
    name: 'Сейткали Аружан Ерлановна',
    displayName: 'Аружан С.',
    preset: null,
    grade: 9,
    joined: '12 дек.',
    via: 'staff',
    declined: null,
    consent: null,
    ...over,
  })
  const holds = (...certificates: StaffCertificate[]) =>
    openStudent.mockResolvedValue({
      ok: true,
      data: { recordedBy: null, guardianName: null, guardianContact: null, grants: [], certificates },
    })
  const show = async (one = student()) => {
    withToasts(<StudentSheet student={one} sheet={{ open: true, onClose: () => {}, onAfterClose: () => {} }} />)
    await waitFor(() => by('school-student-certs'))
  }
  const rows = () =>
    within(by('school-student-certs'))
      .queryAllByTestId('staff-certificate')
      .map((row) => `${row.dataset.id} ${row.dataset.status}`)

  it('lists the certificates, the revoked ones too, by their kind', async () => {
    holds(award(), certificate({ revoked: true, replaced: true, can: NOTHING }))
    await show()
    expect(rows()).toEqual(['QDM-CYGR-9JPK issued', 'QDM-7K4M-2F9X revoked'])
    expect(textOf(by('school-student-certs'))).toContain(ru.certificates.kind.volunteer_hours)
  })

  it('an award is given here, and the list is read again', async () => {
    holds()
    await show()
    expect(textOf(by('school-student-certs'))).toContain(s.empty)
    holds(award())
    await press('award-open')
    type('award-title', 'За лучший доклад')
    await press('award-submit')
    expect(issueAward.mock.calls).toEqual([[{ userId: 'u-1', title: 'За лучший доклад' }]])
    await waitFor(() => expect(rows()).toEqual(['QDM-CYGR-9JPK issued']))
    expect(openStudent).toHaveBeenCalledTimes(2)
  })

  it('but not to somebody whom the school has not confirmed', async () => {
    holds()
    await show(student({ via: null }))
    expect(maybe('award-open')).toBeNull()
  })
})
