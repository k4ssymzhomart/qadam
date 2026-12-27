import { act, fireEvent, screen, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type * as Actions from '@/features/certificates/actions'
import type { StaffCertificate, StudentOption } from '@/features/certificates/staff-types'
import ru from '../../../messages/ru.json'
import { textOf } from '../p3/text-of'
import { award, by, maybe, press, quietDesktop, toasts, type, withToasts } from './staff'

// «Выдать награду» in the inbox and in the sheet of a student (P7-S5).
vi.mock('next/navigation', async (original) => ({
  ...(await original<object>()),
  useRouter: () => ({ push: vi.fn(), refresh: vi.fn() }),
}))
const actions = {
  issueAward: vi.fn<typeof Actions.issueAward>(),
  searchSchoolStudents: vi.fn<typeof Actions.searchSchoolStudents>(),
}
vi.mock('@/features/certificates/actions', () => actions)
const { AwardRow, AwardStudent } = await import('@/components/certificates/award-sheet')

const s = ru.certificates.staff
const person = (id: string, name: string, gradeLabel: string): StudentOption => ({
  id,
  name,
  gradeLabel,
  avatarPreset: null,
})
const ninth = person('u-9', 'Кимова Алина Игоревна', '9 класс')
const tenth = person('u-10', 'Кимова Алина', '10 класс')
const finds = (...people: StudentOption[]) => ({ ok: true as const, data: people })
const open = async (awards: StaffCertificate[] = []) => {
  withToasts(
    <ul>
      <AwardRow awards={awards} />
    </ul>,
  )
  await act(async () => void fireEvent.click(within(by('award-open')).getByRole('button')))
}
/** The search waits until somebody stops typing */
const search = async (q: string) => {
  type('award-student', q)
  await act(async () => void (await vi.advanceTimersByTimeAsync(400)))
}
/** Without the initials in the pictures */
const options = () => screen.queryAllByTestId('award-option').map((row) => textOf(row).replace(/^КА/, ''))
const pick = (i: number) =>
  act(async () => void fireEvent.click(within(screen.getAllByTestId('award-option')[i]!).getByRole('button')))
const invalid = (id: string) => by(id).getAttribute('aria-invalid') === 'true'

beforeEach(() => {
  vi.resetAllMocks()
  vi.useFakeTimers({ shouldAdvanceTime: true })
  quietDesktop()
  actions.searchSchoolStudents.mockResolvedValue(finds(ninth, tenth))
  actions.issueAward.mockResolvedValue({ ok: true, data: { code: 'QDM-CYGR-9JPK' } })
})
afterEach(() => {
  vi.useRealTimers()
  vi.restoreAllMocks()
})

it('the row gets no line under it while its sheet is open: it stays the last one in its box', async () => {
  await open()
  expect(by('award-open').matches(':last-child')).toBe(true)
})

describe('finding the student', () => {
  it('asks from the second letter on, once for a word', async () => {
    await open()
    expect(textOf(by('award-sheet'))).toContain(s.searchHint)
    await search('к')
    expect(actions.searchSchoolStudents).not.toHaveBeenCalled()
    type('award-student', 'ки')
    await search(' ким ')
    expect(actions.searchSchoolStudents.mock.calls).toEqual([[{ q: 'ким' }]])
  })

  it('tells two with one name apart by the patronymic and the grade', async () => {
    await open()
    await search('кимова')
    expect(options()).toEqual(['Кимова Алина Игоревна9 класс', 'Кимова Алина10 класс'])
    await pick(1)
    expect([by('award-chosen').dataset.id, maybe('award-student')]).toEqual(['u-10', null])
    expect(document.activeElement).toBe(by('award-title'))
  })

  it('says that nobody is found, and whom it does not list', async () => {
    actions.searchSchoolStudents.mockResolvedValue(finds())
    await open()
    await search('щщ')
    expect(textOf(by('award-sheet'))).toContain(ru.teacher.school.nobodyFound)
    expect(textOf(by('award-sheet'))).toContain(s.searchHint)
  })

  it('an answer to what was typed before does not replace the one that was asked last', async () => {
    let late: (found: ReturnType<typeof finds>) => void = () => {}
    actions.searchSchoolStudents.mockReturnValueOnce(new Promise((resolve) => (late = resolve)))
    await open()
    await search('ки')
    actions.searchSchoolStudents.mockResolvedValueOnce(finds(tenth))
    await search('алина')
    await act(async () => late(finds(ninth)))
    expect(options()).toEqual(['Кимова Алина10 класс'])
  })

  it('without an answer it offers to ask again', async () => {
    actions.searchSchoolStudents.mockRejectedValueOnce(new TypeError('Failed to fetch'))
    await open()
    await search('ким')
    expect([options(), toasts()]).toEqual([[], [ru.errors.generic]])
    await act(async () => void fireEvent.click(screen.getByRole('button', { name: ru.ui.retry })))
    expect(options()).toHaveLength(2)
  })

  it('the way back shows again what was found', async () => {
    await open()
    await search('ким')
    await pick(0)
    await act(async () => void fireEvent.click(screen.getByRole('button', { name: s.changeStudent })))
    expect(options()).toHaveLength(2)
    expect(document.activeElement).toBe(by('award-student'))
  })
})

describe('giving it', () => {
  it('names what is missing, and the focus goes to the first of it', async () => {
    await open()
    await press('award-submit')
    await act(async () => void (await vi.advanceTimersByTimeAsync(50)))
    expect([invalid('award-student'), invalid('award-title')]).toEqual([true, true])
    expect(document.activeElement).toBe(by('award-student'))
    expect(textOf(by('award-sheet'))).toContain(ru.attendance.board.chooseMissing)
    await search('ким')
    await pick(0)
    type('award-title', ' за ')
    await press('award-submit')
    expect(invalid('award-title')).toBe(true)
    expect(actions.issueAward).not.toHaveBeenCalled()
  })

  it('one award for two taps; then the sheet is ready for the next student, with the same title', async () => {
    let answer: () => void = () => {}
    actions.issueAward.mockReturnValue(
      new Promise((resolve) => (answer = () => resolve({ ok: true, data: { code: 'QDM-CYGR-9JPK' } }))),
    )
    await open()
    await search('ким')
    await pick(1)
    type('award-title', 'За лучший доклад')
    await press('award-submit')
    await press('award-submit')
    expect(actions.issueAward.mock.calls).toEqual([[{ userId: 'u-10', title: 'За лучший доклад' }]])
    await act(async () => answer())
    expect(toasts()).toEqual(['Награда выдана: QDM-CYGR-9JPK'])
    expect([maybe('award-chosen'), by<HTMLInputElement>('award-student').value, options()]).toEqual([null, '', []])
    expect(by<HTMLInputElement>('award-title').value).toBe('За лучший доклад')
  })

  it('a title that the server refuses is marked, everything else is said', async () => {
    actions.issueAward.mockResolvedValueOnce({ ok: false, error: { key: 'errors.title_required', field: 'title' } })
    actions.issueAward.mockResolvedValueOnce({ ok: false, error: { key: 'errors.recipient_not_found' } })
    await open()
    await search('ким')
    await pick(1)
    type('award-title', 'За доклад')
    await press('award-submit')
    expect([invalid('award-title'), toasts()]).toEqual([true, []])
    await press('award-submit')
    expect(toasts()).toEqual([ru.errors.recipient_not_found])
    expect(by('award-chosen').dataset.id).toBe('u-10')
  })
})

it('«Выданные вами награды» with what may be done with each', async () => {
  await open([award(), award({ code: 'QDM-AAAA-0001', revoked: true })])
  const rows = within(by('award-mine')).getAllByTestId('staff-certificate')
  expect(rows.map((row) => [row.dataset.id, row.dataset.status])).toEqual([
    ['QDM-CYGR-9JPK', 'issued'],
    ['QDM-AAAA-0001', 'revoked'],
  ])
})
it('and what stands there before the first one', async () => {
  await open()
  expect(textOf(by('award-mine'))).toBe(s.myAwards + s.noAwards)
})

describe('in the sheet of a student', () => {
  const onIssued = vi.fn()
  beforeEach(async () => {
    withToasts(<AwardStudent student={{ id: 'u-9', name: 'Кимова Алина Игоревна' }} onIssued={onIssued} />)
    await press('award-open')
  })

  it('only the title is asked; after giving it closes and the list is read again', async () => {
    expect([textOf(by('award-sheet')).includes('Кимова Алина Игоревна'), maybe('award-student')]).toEqual([true, null])
    await press('award-submit')
    expect([invalid('award-title'), actions.issueAward.mock.calls]).toEqual([true, []])
    type('award-title', 'Лучший волонтёр')
    await press('award-submit')
    expect(actions.issueAward.mock.calls).toEqual([[{ userId: 'u-9', title: 'Лучший волонтёр' }]])
    expect([maybe('award-sheet'), toasts()]).toEqual([null, ['Награда выдана: QDM-CYGR-9JPK']])
    expect(onIssued).toHaveBeenCalledTimes(1)
  })

  it('stays open when it has failed', async () => {
    actions.issueAward.mockResolvedValue({ ok: false, error: { key: 'errors.forbidden' } })
    type('award-title', 'Лучший волонтёр')
    await press('award-submit')
    expect([by<HTMLInputElement>('award-title').value, toasts()]).toEqual(['Лучший волонтёр', [ru.errors.forbidden]])
    expect(onIssued).not.toHaveBeenCalled()
  })
})
