import { act, fireEvent, screen, waitFor, within } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { ToastProvider, Toaster } from '@/components/ui/toast'
import type { ReportGroup } from '@/features/reports/types'
import type { ActionResult } from '@/lib/errors'
import ru from '../../../messages/ru.json'
import { textOf } from '../p3/text-of'
import { renderWithIntl } from '../render'

// «Жалобы» of the school hub (P5-S8). What stands in the queue and who may decide is tested with the queries and the
// actions; here: what the deputy head reads and what a tap sends.
const actions = {
  hideReportedWork: vi.fn<(input: unknown) => Promise<ActionResult>>(),
  keepReportedItem: vi.fn<(input: unknown) => Promise<ActionResult>>(),
}
vi.mock('@/features/reports/actions', () => actions)
const { ReportsView } = await import('@/features/reports/components/reports-view')

const t = ru.teacher.school
const ID = '50000000-0000-4000-a000-000000000001'
const SEEN = '2026-12-13T05:00:00.123456+00:00'
const group = (over: Partial<ReportGroup> = {}): ReportGroup => ({
  target: { type: 'work', id: ID },
  title: 'Умная теплица',
  reasons: [
    { reason: 'personal_data', count: 1 },
    { reason: 'plagiarism', count: 2 },
  ],
  latest: 'Виден телефон',
  date: '13 дек.',
  seen: SEEN,
  since: '2026-12-10T05:00:00.123456+00:00',
  hold: 'public',
  href: `/teacher/reviews/${ID}`,
  ...over,
})
const show = (...groups: ReportGroup[]) =>
  renderWithIntl(
    <ToastProvider>
      <ReportsView groups={groups} />
      <Toaster />
    </ToastProvider>,
  )
const by = (id: string) => screen.getByTestId(id)
const maybe = (id: string) => screen.queryByTestId(id)
const press = async (id: string) => {
  fireEvent.click(by(id))
  await act(async () => {})
}
const write = (value: string) => fireEvent.change(by('school-report-hide-reason'), { target: { value } })
const reason = () => (by('school-report-hide-reason') as HTMLTextAreaElement).value
const isOpen = (id: string) => (maybe(id) as HTMLDialogElement | null)?.open ?? false
const refusal = (key: string, field?: string): ActionResult => ({ ok: false, error: { key, ...(field && { field }) } })

beforeEach(() => {
  vi.clearAllMocks()
  actions.hideReportedWork.mockResolvedValue({ ok: true, data: undefined })
  actions.keepReportedItem.mockResolvedValue({ ok: true, data: undefined })
})

describe('the queue', () => {
  it('counts things, and tells what, why, how often and what happened so far', () => {
    show(group(), group({ target: { type: 'team', id: ID }, title: 'Smart Astana', href: null, hold: null }))
    expect(screen.getByRole('heading', { level: 2 }).textContent).toBe(`${t.reports} · 2`)
    const [work, team] = screen.getAllByTestId('school-report-row')
    expect([work!.dataset.target, work!.dataset.type]).toEqual([ID, 'work'])
    const text = textOf(work)
    for (const part of [
      t.target.work,
      'Умная теплица',
      `${ru.common.report.reason.personal_data} · 1`,
      `${ru.common.report.reason.plagiarism} · 2`,
      'Виден телефон',
      '13 дек.',
      t.held,
    ])
      expect(text).toContain(part)
    expect(textOf(team)).toContain(t.target.team)
    expect(within(team!).queryByTestId('school-report-hold')).toBeNull()
  })

  it('says how far a work is out of sight', () => {
    show(group({ hold: 'school' }))
    expect(textOf(by('school-report-hold'))).toBe(t.hiddenByReports)
  })

  it('what the school has hidden already is only closed: the author gets no second reason', () => {
    show(group({ hold: 'moderation' }))
    expect(textOf(by('school-report-hold'))).toBe(ru.teacher.review.hidden.moderation)
    expect(maybe('school-report-hide')).toBeNull()
    expect([maybe('school-report-keep'), maybe('school-report-open')]).not.toContain(null)
  })

  it('leads to the work, and each button says about what', () => {
    show(group())
    expect(by('school-report-open').getAttribute('href')).toBe(`/teacher/reviews/${ID}`)
    const names = ['school-report-open', 'school-report-hide', 'school-report-keep'].map((id) =>
      by(id).getAttribute('aria-label'),
    )
    expect(names).toEqual(
      [t.openNamed, t.hideNamed, t.keepNamed].map((name) => name.replace('{title}', 'Умная теплица')),
    )
    // The word on the button is a part of its name (WCAG 2.5.3)
    for (const id of ['school-report-open', 'school-report-hide', 'school-report-keep'])
      expect(by(id).getAttribute('aria-label')).toContain(textOf(by(id)))
  })

  it('only a work can be hidden here; what has a page of its own is changed there', () => {
    show(
      group({ target: { type: 'initiative', id: ID }, title: 'Сбор макулатуры', href: `/teacher/initiatives/${ID}` }),
    )
    expect(maybe('school-report-hide')).toBeNull()
    expect(textOf(by('school-report-row'))).toContain(t.actOnPage)
    expect(maybe('school-report-keep')).not.toBeNull()
  })

  it('a thing that has gone can only be closed', () => {
    show(group({ title: null, href: null, hold: null, latest: null }))
    expect(textOf(by('school-report-row'))).toContain(t.itemGone)
    expect([maybe('school-report-hide'), maybe('school-report-open')]).toEqual([null, null])
    expect(maybe('school-report-keep')).not.toBeNull()
  })

  it('is a sentence and not a nought when nothing waits', () => {
    show()
    expect(screen.getByRole('heading', { level: 2 }).textContent).toBe(t.reports)
    expect(textOf(by('school-reports-empty'))).toBe(`${t.queueEmpty}${t.reportsEmptyBody}`)
    expect(maybe('school-report-row')).toBeNull()
  })
})

describe('«Скрыть»', () => {
  beforeEach(() => {
    show(group())
  })

  it('wants a reason of three letters before it asks', async () => {
    await press('school-report-hide')
    expect(textOf(by('school-report-hide-sheet'))).toContain('Умная теплица')
    for (const short of ['', '  ab  ']) {
      write(short)
      await press('school-report-hide-next')
      expect(isOpen('school-report-hide-question')).toBe(false)
      expect(by('school-report-hide-reason').getAttribute('aria-invalid')).toBe('true')
    }
    write('Личные данные')
    expect(by('school-report-hide-reason').getAttribute('aria-invalid')).not.toBe('true')
    await press('school-report-hide-next')
    expect(isOpen('school-report-hide-question')).toBe(true)
    expect(actions.hideReportedWork).not.toHaveBeenCalled()
  })

  it('asks once more: «Отмена» leads back to the words, the yes sends them', async () => {
    await press('school-report-hide')
    write('Личные данные')
    await press('school-report-hide-next')
    const question = within(by('school-report-hide-question'))
    expect(textOf(by('school-report-hide-question'))).toContain(t.hideBody)
    fireEvent.click(question.getByRole('button', { name: ru.ui.cancel }))
    await waitFor(() => expect(isOpen('school-report-hide-question')).toBe(false))
    expect([isOpen('school-report-hide-sheet'), reason()]).toEqual([true, 'Личные данные'])
    expect(actions.hideReportedWork).not.toHaveBeenCalled()

    await press('school-report-hide-next')
    await press('school-report-confirm')
    expect(actions.hideReportedWork.mock.calls).toEqual([[{ workId: ID, reason: 'Личные данные' }]])
    await waitFor(() => expect(isOpen('school-report-hide-sheet')).toBe(false))
    expect(isOpen('school-report-hide-question')).toBe(false)
    expect(screen.getByText(t.hiddenToast)).not.toBeNull()
  })

  it('a reason that the server does not take: the question goes, the field says why, the words stay', async () => {
    actions.hideReportedWork.mockResolvedValue(refusal('teacher.school.reasonHint', 'reason'))
    await press('school-report-hide')
    write('Личные данные')
    await press('school-report-hide-next')
    await press('school-report-confirm')
    await waitFor(() => expect(isOpen('school-report-hide-question')).toBe(false))
    expect([isOpen('school-report-hide-sheet'), reason()]).toEqual([true, 'Личные данные'])
    expect(by('school-report-hide-reason').getAttribute('aria-invalid')).toBe('true')
  })

  it('without an answer the question stays and says so; nothing is lost', async () => {
    actions.hideReportedWork.mockResolvedValue(refusal('errors.generic'))
    await press('school-report-hide')
    write('Личные данные')
    await press('school-report-hide-next')
    await press('school-report-confirm')
    expect(isOpen('school-report-hide-question')).toBe(true)
    expect(screen.getAllByText(ru.errors.generic).length).toBeGreaterThan(0)
    expect(reason()).toBe('Личные данные')
  })

  it('a colleague was faster: both sheets close, and a line says that it is decided', async () => {
    actions.hideReportedWork.mockResolvedValue(refusal('admin.alreadyDecided'))
    await press('school-report-hide')
    write('Личные данные')
    await press('school-report-hide-next')
    await press('school-report-confirm')
    await waitFor(() => expect(isOpen('school-report-hide-sheet')).toBe(false))
    expect(isOpen('school-report-hide-question')).toBe(false)
    expect(screen.getByText(ru.admin.alreadyDecided)).not.toBeNull()
  })
})

describe('«Оставить»', () => {
  it('asks once and closes only the reports that were on the screen', async () => {
    show(group())
    await press('school-report-keep')
    expect(textOf(by('school-report-keep-question'))).toContain(t.keepBody)
    fireEvent.click(within(by('school-report-keep-question')).getByRole('button', { name: ru.ui.cancel }))
    await waitFor(() => expect(isOpen('school-report-keep-question')).toBe(false))
    expect(actions.keepReportedItem).not.toHaveBeenCalled()

    await press('school-report-keep')
    await press('school-report-confirm')
    expect(actions.keepReportedItem.mock.calls).toEqual([[{ targetType: 'work', targetId: ID, seen: SEEN }]])
    await waitFor(() => expect(isOpen('school-report-keep-question')).toBe(false))
    expect(screen.getByText(t.keptToast)).not.toBeNull()
  })

  it('a colleague was faster: says so and closes', async () => {
    actions.keepReportedItem.mockResolvedValue(refusal('admin.alreadyDecided'))
    show(group({ target: { type: 'team', id: ID }, title: 'Smart Astana', href: null, hold: null }))
    await press('school-report-keep')
    await press('school-report-confirm')
    await waitFor(() => expect(isOpen('school-report-keep-question')).toBe(false))
    expect(screen.getByText(ru.admin.alreadyDecided)).not.toBeNull()
  })
})
