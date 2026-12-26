import { act, fireEvent, screen, waitFor, within } from '@testing-library/react'
import { useState } from 'react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { ToastProvider, Toaster } from '@/components/ui/toast'
import type { ActionResult } from '@/lib/errors'
import ru from '../../../messages/ru.json'
import { textOf } from '../p3/text-of'
import { renderWithIntl } from '../render'

const actions = { createReport: vi.fn<(input: unknown) => Promise<ActionResult>>() }
vi.mock('@/features/reports/actions', () => actions)

const { ReportSheet } = await import('@/features/reports/components/report-sheet')

const t = ru.common.report
const target = { type: 'work', id: '7a0f6f0e-3c1b-4c53-9a6e-0a5c1f1d2e3f' } as const
const by = (id: string) => screen.getByTestId(id)
const press = async (id: string) => {
  fireEvent.click(by(id))
  await act(async () => {})
}
const write = (value: string) => fireEvent.input(by('report-details'), { target: { value } })
const isOpen = () => (by('report-sheet') as HTMLDialogElement).open

function Page() {
  const [open, setOpen] = useState(false)
  return (
    <ToastProvider>
      <div data-testid="picture">
        <button type="button" data-testid="report-open" onClick={() => setOpen(true)} />
        <ReportSheet open={open} onClose={() => setOpen(false)} target={target} />
      </div>
      <Toaster />
    </ToastProvider>
  )
}
beforeEach(async () => {
  vi.clearAllMocks()
  actions.createReport.mockResolvedValue({ ok: true, data: undefined })
  renderWithIntl(<Page />)
  await press('report-open')
})

describe('ReportSheet (P4-S20)', () => {
  it('stands beside the page: a turned tablet hides the picture whose menu has opened it', () => {
    expect(isOpen()).toBe(true)
    expect(by('picture').contains(by('report-sheet'))).toBe(false)
  })

  it('offers the six reasons, none of them picked, and always the line about danger', async () => {
    const reasons = within(screen.getByRole('radiogroup', { name: t.reasonLabel })).getAllByRole('radio')
    expect(reasons.map((one) => one.dataset.testid)).toEqual(
      ['personal_data', 'bullying', 'plagiarism', 'inappropriate', 'spam', 'other'].map(
        (one) => `report-reason-${one}`,
      ),
    )
    expect(reasons.some((one) => (one as HTMLInputElement).checked)).toBe(false)
    expect(textOf(by('report-danger'))).toBe(t.danger)
    await press('report-reason-bullying')
    expect(textOf(by('report-danger'))).toBe(t.danger)
  })

  it('starts at the line about danger: at the first reason, large text would scroll it out of sight', () => {
    expect(document.activeElement).toBe(by('report-danger'))
  })

  it('sends a reason without words, says thank you and closes', async () => {
    await press('report-reason-spam')
    await press('report-submit')
    expect(actions.createReport.mock.calls).toEqual([
      [{ targetType: 'work', targetId: target.id, reason: 'spam', details: '' }],
    ])
    await waitFor(() => expect(isOpen()).toBe(false))
    expect(screen.getByText(t.sent)).not.toBeNull()
  })

  it('asks for the reason at the first option', async () => {
    write('Скопировано')
    await press('report-submit')
    expect(actions.createReport).not.toHaveBeenCalled()
    const first = by('report-reason-personal_data')
    expect(document.activeElement).toBe(first)
    // Under the six rows it would be out of sight on a phone
    const missing = screen.getByText(t.reasonMissing)
    expect(missing.compareDocumentPosition(first) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    const group = screen.getByRole('radiogroup', { name: t.reasonLabel })
    expect(document.getElementById(group.getAttribute('aria-describedby')!)?.contains(missing)).toBe(true)
    await press('report-reason-plagiarism')
    expect(screen.queryByText(t.reasonMissing)).toBeNull()
    expect((by('report-details') as HTMLTextAreaElement).value).toBe('Скопировано')
  })

  it('counts to 300 characters and does not send more', async () => {
    await press('report-reason-other')
    write('я'.repeat(301))
    expect(textOf(by('report-sheet'))).toContain('301 / 300')
    await press('report-submit')
    expect(screen.getByText('Не больше 300 символов.')).not.toBeNull()
    expect(document.activeElement).toBe(by('report-details'))
    write('я'.repeat(300))
    await press('report-submit')
    expect(actions.createReport).toHaveBeenCalledTimes(1)
  })

  it('too many reports today: says so in the open sheet and keeps the words', async () => {
    actions.createReport.mockResolvedValue({ ok: false, error: { key: 'common.report.tooMany' } })
    await press('report-reason-bullying')
    write('В комментариях к команде')
    await press('report-submit')
    expect(isOpen()).toBe(true)
    expect(within(by('report-sheet')).getByRole('alert').textContent).toBe(t.tooMany)
    expect((by('report-reason-bullying') as HTMLInputElement).checked).toBe(true)
    expect((by('report-details') as HTMLTextAreaElement).value).toBe('В комментариях к команде')
  })

  it('puts a refusal that names a field under it', async () => {
    actions.createReport.mockResolvedValue({
      ok: false,
      error: { key: 'common.report.detailsMax', values: { n: '300' }, field: 'details' },
    })
    await press('report-reason-other')
    await press('report-submit')
    expect(by('report-details').getAttribute('aria-invalid')).toBe('true')
    expect(within(by('report-sheet')).queryByRole('alert')).toBeNull()
  })

  it('is empty again the next time', async () => {
    await press('report-reason-other')
    write('Передумано')
    fireEvent.click(screen.getByRole('button', { name: ru.ui.cancel }))
    await waitFor(() => expect((by('report-details') as HTMLTextAreaElement).value).toBe(''))
    expect((by('report-reason-other') as HTMLInputElement).checked).toBe(false)
  })
})
