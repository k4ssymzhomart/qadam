import { act, cleanup, fireEvent, screen, waitFor, within } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { Toaster, ToastProvider } from '@/components/ui/toast'
import type { submitWork as Submit } from '@/features/works/actions'
import { checkDraft } from '@/features/works/draft-check'
import type { WorkForm } from '@/features/works/types'
import ru from '../../../messages/ru.json'
import { textOf } from '../p3/text-of'
import { inIntl, renderWithIntl } from '../render'
import { draftWork, TEACHER, VERSION, WORK } from './work-form'

// «Отправить на проверку» on the page of a draft (P4-S5): the teacher can be picked there too, and what is missing is told
// as it is now. The rest of these sheets is in work-page.test.tsx.
const router = { push: vi.fn(), refresh: vi.fn(), back: vi.fn() }
vi.mock('next/navigation', async (original) => ({ ...(await original<object>()), useRouter: () => router }))
const submitWork = vi.fn<typeof Submit>()
vi.mock('@/features/works/actions', () => ({ submitWork, withdrawWork: vi.fn() }))
const { WorkActions } = await import('@/features/works/components/work-actions')

const t = ru.projects
const pool = t.builder.reviewerPool
const by = (id: string) => screen.getByTestId(id)
const press = async (target: string | HTMLElement) => {
  await act(async () => void fireEvent.click(typeof target === 'string' ? by(target) : target))
}
const page = (form: WorkForm) => (
  <ToastProvider>
    <WorkActions
      work={{
        ...{ id: WORK, title: 'Вода в Есиле', shareHref: `/projects/${WORK}`, status: 'draft', handInAt: null },
        ...{ defended: false, round: 1, final: false, hidden: false, hasCertificate: false },
      }}
      draft={checkDraft(form)}
    />
    <Toaster />
  </ToastProvider>
)
const open = (form = draftWork()) => {
  const { rerender } = renderWithIntl(page(form))
  return (next: WorkForm) => act(async () => rerender(inIntl(page(next))))
}

beforeEach(() => {
  vi.resetAllMocks()
  localStorage.clear()
  submitWork.mockResolvedValue({ ok: true, data: { firstSubmit: false } })
})

describe('who reads it first', () => {
  const pick = async (name: string | RegExp) => {
    await press('builder-reviewer')
    await press(screen.getByRole('radio', { name }))
  }
  /** What the sheet says, and what its field shows */
  const said = () => [
    textOf(by('submit-sheet')).includes('Проверит: Елена П.') ? 'Елена П.' : pool,
    textOf(by('builder-reviewer')),
  ]

  it('can be picked here, and is still picked when the student comes back later', async () => {
    open()
    await press('work-submit')
    expect(said()).toEqual([pool, pool])
    await pick(/Елена П\./)
    expect(said()).toEqual(['Елена П.', 'Елена П.'])
    cleanup()

    open()
    await press('work-submit')
    expect(said()).toEqual(['Елена П.', 'Елена П.'])
    await press('submit-sheet-confirm')
    const sent = { workId: WORK, version: VERSION, reviewerId: TEACHER, noSurnameConfirmed: false }
    expect(submitWork).toHaveBeenCalledExactlyOnceWith(sent)
    await waitFor(() => expect(screen.queryByTestId('submit-sheet')).toBeNull())
    expect(localStorage).toHaveLength(0) // the database knows now
  })

  it('is the one of the last time, until somebody else is picked', async () => {
    open(draftWork({ values: { reviewerId: TEACHER } }))
    await press('work-submit')
    expect(said()).toEqual(['Елена П.', 'Елена П.'])
    await pick(pool)
    expect(said()).toEqual([pool, pool])
    submitWork.mockResolvedValueOnce({ ok: false, error: { key: 'errors.invalid_transition' } })
    await press('submit-sheet-confirm')
    expect(submitWork).toHaveBeenLastCalledWith(expect.objectContaining({ reviewerId: undefined }))
    await waitFor(() => expect(screen.queryByTestId('submit-sheet')).toBeNull())
    await press('work-submit') // nothing was sent, so the choice is still there
    expect(said()).toEqual([pool, pool])
  })
})

describe('what is missing', () => {
  const list = () => {
    const sheet = screen.queryByTestId('work-unfinished')
    return sheet && within(sheet).getAllByRole('listitem').map(textOf)
  }
  const [title, noFile] = [{ title: 'Во' }, { links: [] }]

  it('is told as it is now, although the page was older when the button was pressed', async () => {
    const arrive = open(draftWork({ values: { ...title, ...noFile } }))
    await press('work-submit')
    expect(list()).toEqual([t.builder.errTitle, ru.errors.file_or_link_required])
    await arrive(draftWork({ values: title }))
    expect(list()).toEqual([t.builder.errTitle])
    await arrive(draftWork())
    await waitFor(() => expect(list()).toBeNull())
    await press('work-submit')
    expect(by('submit-sheet').hasAttribute('open')).toBe(true)
  })

  it('may be a file that a teammate has added since: then the server looks', async () => {
    submitWork.mockResolvedValueOnce({ ok: false, error: { key: 'errors.file_or_link_required', field: 'files' } })
    open(draftWork({ values: noFile, withOthers: true }))
    await press('work-submit')
    expect(list()).toBeNull()
    await press('submit-sheet-confirm')
    await waitFor(() => expect(screen.queryByTestId('submit-sheet')).toBeNull())
    expect(textOf(by('toast'))).toContain(ru.errors.file_or_link_required) // there is none after all
  })
})
