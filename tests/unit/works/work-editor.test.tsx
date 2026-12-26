import { act, cleanup, fireEvent, screen, waitFor, within } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { Toaster, ToastProvider } from '@/components/ui/toast'
import type {
  saveWorkDraft as SaveDraft,
  submitWork as Submit,
  withdrawWork as Withdraw,
} from '@/features/works/actions'
import type { WorkFeedback, WorkForm } from '@/features/works/types'
import ru from '../../../messages/ru.json'
import { textOf } from '../p3/text-of'
import { inIntl, renderWithIntl } from '../render'
import { draftWork, file, FileManager, files, hear, rowOf, signedInClient, TEACHER, WORK } from './work-form'

// /projects/[id]/edit in every status of a work, for the author and for the team (P4-S1, P4-S4 to P4-S6).
const router = { replace: vi.fn(), push: vi.fn(), refresh: vi.fn(), back: vi.fn() }
vi.mock('next/navigation', async (original) => ({ ...(await original<object>()), useRouter: () => router }))
const actions = {
  saveWorkDraft: vi.fn<typeof SaveDraft>(),
  submitWork: vi.fn<typeof Submit>(),
  withdrawWork: vi.fn<typeof Withdraw>(),
}
vi.mock('@/features/works/actions', () => ({ ...actions, setWorkPrivacy: vi.fn(), getWorkFileUrl: vi.fn() }))
vi.mock('@/features/teams/actions', () => ({ createTeamCall: vi.fn() }))
vi.mock('@/features/works/components/file-manager', () => ({ FileManager }))
vi.mock('@/lib/supabase/client', () => signedInClient())
const { WorkEditor } = await import('@/features/works/components/work-editor')

const t = ru.projects
const b = t.builder
const no = (key: string, field?: string) => ({ ok: false as const, error: { key, ...(field && { field }) } })
const by = <E extends HTMLElement = HTMLInputElement>(id: string) => screen.getByTestId<E>(id)
const maybe = (id: string) => screen.queryByTestId(id)
const type = (id: string, value: string) => fireEvent.change(by(id), { target: { value } })
const press = async (target: string | HTMLElement) => {
  const button = typeof target === 'string' ? by(target) : target
  button.focus()
  fireEvent.click(button)
  await act(async () => {})
}
const close = () => press(screen.getAllByRole('button', { name: ru.ui.close })[0]!)
const focused = () => document.activeElement?.getAttribute('data-testid') ?? document.activeElement?.tagName
const asks = (id: string) => (maybe(id) as HTMLDialogElement | null)?.open === true
const FEEDBACK: WorkFeedback = {
  decision: 'needs_revision',
  reviewer: 'Елена П.',
  comment: 'Добавь, когда взяты пробы.',
  grade: null,
  date: '12 дек.',
}
const returned = (over: Parameters<typeof draftWork>[0] = {}) =>
  draftWork({
    status: 'needs_revision',
    round: 2,
    feedback: FEEDBACK,
    ...over,
    values: { reviewerId: TEACHER, ...over.values },
  })

const page = (form: WorkForm) => (
  <ToastProvider>
    <WorkEditor form={form} />
    <Toaster />
  </ToastProvider>
)
const open = (form: WorkForm) => {
  const { rerender } = renderWithIntl(page(form))
  return (next: WorkForm) => act(async () => rerender(inIntl(page(next))))
}

beforeEach(() => {
  vi.resetAllMocks()
  localStorage.clear()
  files.reset()
  window.history.pushState({}, '', `/projects/${WORK}/edit`)
  window.scrollTo = vi.fn()
  Element.prototype.scrollIntoView = vi.fn()
  actions.saveWorkDraft.mockResolvedValue({ ok: true, data: { id: WORK, version: '2026-12-20T08:00:00Z' } })
  actions.submitWork.mockResolvedValue({ ok: true, data: { firstSubmit: false } })
  actions.withdrawWork.mockResolvedValue({ ok: true, data: undefined })
})

describe('a work that was returned', () => {
  it('has the words of the teacher in sight, and goes to the same one again', async () => {
    open(returned())
    expect(textOf(by('work-status'))).toBe(t.status.needs_revision)
    expect(textOf(by('work-round'))).toContain('2')
    expect(textOf(by('work-feedback'))).toContain('Добавь, когда взяты пробы.')
    expect(textOf(by('builder-reviewer'))).toContain('Елена П.')
    expect(textOf(by('builder-submit'))).toBe(t.submitAgain)
    type('builder-title', 'Вода в Есиле, осень')
    await press('builder-submit')
    await press('submit-sheet-confirm')
    expect(actions.saveWorkDraft).toHaveBeenCalledWith(expect.objectContaining({ title: 'Вода в Есиле, осень' }))
    expect(actions.submitWork).toHaveBeenCalledExactlyOnceWith(
      expect.objectContaining({ workId: WORK, reviewerId: TEACHER }),
    )
    await waitFor(() => expect(router.replace).toHaveBeenCalledWith(`/projects/${WORK}`))
    // On the page and not in the sheet: what is said there goes with it
    expect([textOf(maybe('toast')), maybe('sheet-message')]).toEqual([t.sent.title, null])
    expect(maybe('work-sent')).toBeNull()
  })

  it('can go to any teacher this time', async () => {
    open(returned())
    await press('builder-reviewer')
    fireEvent.click(screen.getByRole('radio', { name: t.builder.reviewerPool }))
    await press('builder-submit')
    await press('submit-sheet-confirm')
    expect(actions.submitWork).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({ reviewerId: null }))
  })

  describe('the teacher who was picked in an earlier visit', () => {
    const marat = { id: '10000000-0000-4000-a000-000000000003', name: 'Марат Б.', meta: 'Физика' }
    const teachers = [{ id: TEACHER, name: 'Елена П.', meta: 'Химия' }, marat]
    const visit = async (over: Parameters<typeof returned>[0], picks?: RegExp | string) => {
      open(returned({ reviewers: teachers, ...over }))
      if (picks) {
        await press('builder-reviewer')
        fireEvent.click(screen.getByRole('radio', { name: picks }))
      }
      const picked = textOf(by('builder-reviewer'))
      cleanup()
      return picked
    }

    it('is picked again, also «any teacher»', async () => {
      await visit({}, /Марат Б\./)
      expect(await visit({})).toBe('Марат Б.')
      await visit({}, t.builder.reviewerPool)
      expect(await visit({})).toBe(t.builder.reviewerPool)
    })

    it('is no choice any more after leaving the school', async () => {
      await visit({}, /Марат Б\./)
      expect(await visit({ reviewers: [teachers[0]!] })).toBe('Елена П.')
    })

    it('gives way to the one who has had the work since, sent from another phone', async () => {
      await visit({ values: { reviewerId: null } }, /Марат Б\./)
      expect(await visit({ values: { reviewerId: null } })).toBe('Марат Б.')
      expect(await visit({ values: { reviewerId: TEACHER } })).toBe('Елена П.')
    })
  })

  it('closes at once while nothing is changed, else it asks for the changes, not for a draft', async () => {
    open(returned())
    await close()
    expect(router.replace).toHaveBeenCalledExactlyOnceWith(`/projects/${WORK}`)
    router.replace.mockClear()
    cleanup()
    open(returned())
    type('builder-title', 'Не сохранять')
    await close()
    expect(asks('builder-leave')).toBe(true)
    expect(screen.getByText(b.saveChangesQ)).not.toBeNull()
    await press(screen.getByRole('button', { name: b.leaveWithoutSaving }))
    await waitFor(() => expect(router.replace).toHaveBeenCalledWith(`/projects/${WORK}`))
    expect(actions.saveWorkDraft).not.toHaveBeenCalled()
  })
})

describe('a draft', () => {
  it('ends in the moment when it is sent for the first time', async () => {
    const show = open(draftWork())
    await press('builder-submit')
    await press('submit-sheet-confirm')
    await screen.findByTestId('work-sent')
    await show(draftWork({ status: 'submitted' })) // the action renders the page again
    expect(maybe('work-sent')).not.toBeNull()
    expect(maybe('work-locked')).toBeNull()
  })

  it('lists every mistake of «Отправить», has the focus there and leads to each', async () => {
    files.wrong = 'projects.builder.linkHttps'
    open(draftWork({ files: [file('a')], values: { title: 'Во', description: 'Коротко', subject: '' } }))
    type('builder-tag-input', 'а'.repeat(31))
    await press('builder-submit')
    const links = within(by('error-summary')).getAllByRole('link')
    expect(links.map(textOf)).toEqual([
      b.errTitle,
      ru.errors.description_too_short,
      b.errSubject,
      expect.stringContaining('30'),
      b.linkHttps,
      b.noSurnameRequired,
    ])
    await waitFor(() => expect(focused()).toBe('error-summary'))
    expect(asks('submit-sheet')).toBe(false)
    for (const [i, id] of ['builder-title', 'builder-description', 'builder-subject', 'builder-tag-input'].entries()) {
      await press(links[i]!)
      expect(focused()).toBe(id)
    }
    await press(links[5]!)
    expect(focused()).toBe('builder-no-surname')
  })

  it('lists what the server finds, too', async () => {
    actions.submitWork.mockResolvedValue({
      ok: false,
      error: {
        key: 'errors.description_too_short',
        field: 'description',
        more: [{ key: 'projects.builder.errSubject', field: 'subject' }],
      },
    } as never)
    open(draftWork())
    await press('builder-submit')
    await press('submit-sheet-confirm')
    const links = within(by('error-summary')).getAllByRole('link')
    expect(links.map(textOf)).toEqual([ru.errors.description_too_short, b.errSubject])
    await waitFor(() => expect(focused()).toBe('error-summary'))
  })

  it('without a file is stopped here when one works alone; in a team the server looks', async () => {
    const empty = { values: { links: [] } }
    const { unmount } = renderWithIntl(page(draftWork(empty)))
    await press('builder-submit')
    expect([asks('submit-sheet'), textOf(by('files'))]).toEqual([false, ru.errors.file_or_link_required])
    unmount()

    open(draftWork({ ...empty, withOthers: true }))
    await press('builder-submit')
    expect([asks('submit-sheet'), textOf(by('files'))]).toEqual([true, ''])
    actions.submitWork.mockResolvedValueOnce(no('errors.file_or_link_required', 'files')) // there is none after all
    await press('submit-sheet-confirm')
    await waitFor(() => expect(asks('submit-sheet')).toBe(false))
    expect(textOf(by('files'))).toBe(ru.errors.file_or_link_required)
    await press('builder-submit')
    await press('submit-sheet-confirm')
    await screen.findByTestId('work-sent')
  })

  it('is not sent before somebody has read what a teammate has written meanwhile', async () => {
    const form = draftWork()
    const outdated = no('projects.builder.draftChanged')
    actions.submitWork.mockResolvedValueOnce(outdated)
    actions.saveWorkDraft.mockResolvedValueOnce({
      ok: true,
      data: { id: WORK, version: 'v2', newer: rowOf(form, { title: 'Вода в Есиле и в Нуре' }) },
    })
    open(form)
    await press('builder-submit')
    await press('submit-sheet-confirm')
    expect(by('builder-title').value).toBe('Вода в Есиле и в Нуре')
    expect(screen.getAllByText(b.draftChanged)).not.toEqual([])
    expect(maybe('work-sent')).toBeNull()
    await press('builder-submit')
    await press('submit-sheet-confirm')
    expect(actions.submitWork).toHaveBeenLastCalledWith(expect.objectContaining({ workId: WORK, version: 'v2' }))
    await screen.findByTestId('work-sent')
  })

  it('asks which text stays when two have written, and lists the question until it is answered', async () => {
    const form = draftWork()
    const theirs = 'Мы сравнили воду в пяти местах. '.repeat(4)
    actions.saveWorkDraft.mockResolvedValueOnce({
      ok: true,
      data: { id: WORK, version: 'v2', newer: rowOf(form, { description: theirs }) },
    })
    open(form)
    type('builder-description', `${form.values.description} И ещё раз весной.`)
    await press('builder-save')
    expect(router.replace).not.toHaveBeenCalled()
    expect(textOf(by('other-text'))).toBe(theirs.trim())
    await press('builder-submit')
    const [link] = within(by('error-summary')).getAllByRole('link')
    expect(textOf(link)).toBe(b.chooseDescription)
    await press(link!)
    expect(focused()).toBe('builder-description')
    await press('other-text-mine')
    expect([maybe('other-text'), focused()]).toEqual([null, 'builder-description'])
    await press('builder-save')
    await waitFor(() => expect(router.replace).toHaveBeenCalledWith(`/projects/${WORK}`))
    expect(actions.saveWorkDraft).toHaveBeenLastCalledWith({
      id: WORK,
      version: 'v2',
      description: `${form.values.description} И ещё раз весной.`,
    })
  })

  it('is not sent or left while a file has not arrived', async () => {
    open(draftWork())
    files.failed = true
    await hear({ busy: false })
    await press('builder-submit')
    expect(textOf(by('error-summary'))).toContain(ru.hackathons.fileFailed)
    await press('builder-save')
    expect(router.replace).not.toHaveBeenCalled()
    files.failed = false
    await press('builder-save')
    await waitFor(() => expect(router.replace).toHaveBeenCalledWith(`/projects/${WORK}`))
  })

  it('does not lead to the page of a team while files are on their way', async () => {
    open(draftWork())
    await hear({ busy: true })
    await press('teamcall-open')
    expect(maybe('teamcall-submit')).toBeNull()
    expect(screen.getAllByText(b.uploading)).not.toEqual([])
    await hear({ busy: false })
    await press('teamcall-open')
    expect(maybe('teamcall-submit')).not.toBeNull()
  })

  it('leaves the signature to the author when a teammate has opened it', () => {
    open(draftWork({ signature: null, author: 'Дана О.', team: { id: 't-1', name: 'Чистая вода' } }))
    expect(maybe('builder-signature-name')).toBeNull()
    expect(by('builder-visibility-school').checked).toBe(true)
    expect(textOf(by('work-team'))).toBe('Чистая вода')
  })

  describe('grades 5–8 under their name (docs/01 §7.5)', () => {
    const signature = { pseudonym: 'qadam-1a2b', name: 'Дана О.', young: true }
    const mine = (over: Parameters<typeof draftWork>[0] = {}) =>
      draftWork({ signature, young: true, files: [file('a')], ...over, values: { authorDisplay: 'name' } })

    it('are asked about the files as soon as everybody is to see the work', async () => {
      open(mine())
      expect(maybe('builder-no-surname')).toBeNull()
      await press('builder-visibility-public')
      await press('builder-submit')
      expect(textOf(by('error-summary'))).toContain(b.noSurnameRequired)
      expect(asks('submit-sheet')).toBe(false)
      const wrong = () => by('builder-no-surname').getAttribute('aria-invalid')
      expect(wrong()).toBe('true')

      await press('builder-visibility-school') // the school may read the name
      expect(maybe('builder-no-surname')).toBeNull()
      await press('builder-visibility-public')
      expect(wrong()).toBeNull() // the mistake has gone with what it was about
      await press('builder-no-surname')
      await press('builder-submit')
      await press('submit-sheet-confirm')
      expect(actions.submitWork).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({ noSurnameConfirmed: true }))
    })

    it('a teammate is asked for them', async () => {
      open(mine({ signature: null, author: 'Дана О.', team: { id: 't-1', name: 'Чистая вода' } }))
      await press('builder-visibility-public')
      expect(maybe('builder-no-surname')).not.toBeNull()
    })

    it('the page learns it from the server when it does not know yet', async () => {
      actions.submitWork.mockResolvedValueOnce(no('projects.builder.noSurnameRequired', 'noSurname'))
      open(draftWork({ files: [file('a')], values: { authorDisplay: 'name', visibility: 'public' } }))
      await press('builder-submit')
      await press('submit-sheet-confirm')
      await press('builder-no-surname')
      await press('builder-submit')
      await press('submit-sheet-confirm')
      expect(actions.submitWork).toHaveBeenLastCalledWith(expect.objectContaining({ noSurnameConfirmed: true }))
    })

    it('an accepted work that goes to everybody asks the same, whoever of the team does it', async () => {
      open(mine({ status: 'reviewed', signature: null, author: 'Дана О.' }))
      await press('work-privacy')
      await press('builder-visibility-public')
      expect(maybe('builder-no-surname')).not.toBeNull()
    })
  })

  it('of a hackathon team is handed in there, once it is saved', async () => {
    const hackathon = { id: 'h-1', title: 'Smart City' }
    open(draftWork({ hackathon, handInAt: 'h-1', team: { id: 't-1', name: 'Чистая вода' } }))
    expect(maybe('builder-submit')).toBeNull()
    expect(textOf(by('builder-hackathon'))).toBe('Для хакатона «Smart City»')
    type('builder-title', 'Датчики на перекрёстке')
    await press('work-hand-in')
    await waitFor(() => expect(router.replace).toHaveBeenCalledWith('/hackathons/h-1'))
    expect(actions.saveWorkDraft).toHaveBeenCalledWith(expect.objectContaining({ title: 'Датчики на перекрёстке' }))
  })

  it('closes when somebody of the team has sent it meanwhile', async () => {
    actions.saveWorkDraft.mockResolvedValue(no('errors.forbidden'))
    const show = open(draftWork())
    type('builder-title', 'Новое название')
    await press('builder-save')
    expect(router.refresh).toHaveBeenCalled()
    await show(draftWork({ status: 'submitted' }))
    expect(textOf(by('work-locked'))).toBe(t.lockedSubmitted)
    expect(maybe('builder-title')).toBeNull()
    expect(focused()).toBe('H1')
  })
})

describe('a work that nobody can change now', () => {
  const summary = () => screen.getAllByRole('listitem').map(textOf)

  it('with a teacher: to read, to change who sees it, and to take back', async () => {
    const show = open(draftWork({ status: 'submitted', values: { reviewerId: TEACHER } }))
    expect(textOf(by('work-locked'))).toBe(t.lockedSubmitted)
    expect(maybe('builder-title')).toBeNull()
    expect(maybe('work-privacy')).not.toBeNull()
    expect(summary().join()).toContain('Елена П.')
    await press('work-withdraw')
    expect(asks('work-withdraw-sheet')).toBe(true)
    await press(within(by('work-withdraw-sheet')).getByTestId('confirm-sheet-confirm'))
    expect(actions.withdrawWork).toHaveBeenCalledWith({ workId: WORK })
    await show(draftWork())
    await waitFor(() => expect(by('builder-title').value).toBe('Вода в Есиле'))
    await waitFor(() => expect(focused()).toBe('H1')) // the pressed button is gone
  })

  it('accepted meanwhile: says so and offers nothing any more', async () => {
    actions.withdrawWork.mockResolvedValue(no('errors.not_withdrawable'))
    const show = open(draftWork({ status: 'submitted' }))
    await press('work-withdraw')
    await press(within(by('work-withdraw-sheet')).getByTestId('confirm-sheet-confirm'))
    expect(screen.getAllByText(ru.errors.not_withdrawable)).not.toEqual([])
    await show(draftWork({ status: 'reviewed' }))
    expect([textOf(by('work-locked')), maybe('work-withdraw')]).toEqual([t.lockedReviewed, null])
    expect(maybe('work-privacy')).not.toBeNull()
    await waitFor(() => expect(focused()).toBe('H1'))
  })

  it('handed in to a hackathon: neither changed nor withdrawn', () => {
    open(draftWork({ status: 'submitted', final: true }))
    expect([textOf(by('work-locked')), maybe('work-withdraw')]).toEqual([t.lockedFinal, null])
  })
})
