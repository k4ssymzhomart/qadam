import { act, cleanup, fireEvent, screen, waitFor, within } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { Toaster, ToastProvider } from '@/components/ui/toast'
import type { createTeamCall as CreateTeam } from '@/features/teams/actions'
import type { saveWorkDraft as SaveDraft, submitWork as Submit } from '@/features/works/actions'
import type { WorkForm } from '@/features/works/types'
import ru from '../../../messages/ru.json'
import { textOf } from '../p3/text-of'
import { renderWithIntl } from '../render'
import {
  draftWork,
  file,
  FileManager,
  files,
  GITHUB,
  hear,
  LONG,
  ME,
  newWork,
  rowOf,
  signedInClient,
  TEACHER,
  VERSION,
  WORK,
} from './work-form'

// The builder from the first question to «Работа на проверке.» (P4-S1 to P4-S5, P4-S9). How a draft is saved is the matter
// of draft-saver.test.ts, and where «back» leads of builder-steps.test.tsx.
const router = { replace: vi.fn(), push: vi.fn(), refresh: vi.fn(), back: vi.fn() }
vi.mock('next/navigation', async (original) => ({ ...(await original<object>()), useRouter: () => router }))
const saveWorkDraft = vi.fn<typeof SaveDraft>()
const submitWork = vi.fn<typeof Submit>()
const createTeamCall = vi.fn<typeof CreateTeam>()
vi.mock('@/features/works/actions', () => ({ saveWorkDraft, submitWork }))
vi.mock('@/features/teams/actions', () => ({ createTeamCall }))
vi.mock('@/features/works/components/file-manager', () => ({ FileManager }))
vi.mock('@/lib/supabase/client', () => signedInClient())
const { WorkBuilder } = await import('@/features/works/components/work-builder')

const t = ru.projects
const b = t.builder
const no = (key: string, field?: string) => ({ ok: false as const, error: { key, ...(field && { field }) } })
const by = <E extends HTMLElement = HTMLInputElement>(id: string) => screen.getByTestId<E>(id)
const maybe = (id: string) => screen.queryByTestId(id)
const type = (id: string, value: string) => fireEvent.change(by(id), { target: { value } })
const press = async (target: string | HTMLElement) => {
  fireEvent.click(typeof target === 'string' ? by(target) : target)
  await act(async () => {})
}
const close = () => press(screen.getAllByRole('button', { name: ru.ui.close })[0]!)
const title = () => textOf(screen.getAllByRole('heading', { level: 1 })[0])
const at = (step: keyof typeof b.steps) => waitFor(() => expect(title()).toBe(b.steps[step]))
const focused = () => document.activeElement?.getAttribute('data-testid') ?? document.activeElement?.id
const errors = () => textOf(maybe('error-summary'))
const errorOf = (id: string) => {
  const ids = by(id).getAttribute('aria-describedby')?.split(' ') ?? []
  return textOf(document.getElementById(ids[0] ?? ''))
}
const inputs = () => saveWorkDraft.mock.calls.map(([input]) => input)
const asks = (id: string) => (maybe(id) as HTMLDialogElement | null)?.open === true

const open = async (form: WorkForm, step?: string) => {
  // The router leaves a state of its own in every entry
  window.history.pushState({}, '', `/projects/new${step ? `#draft=${WORK}&step=${step}` : ''}`)
  renderWithIntl(
    <ToastProvider>
      <WorkBuilder form={form} />
      <Toaster />
    </ToastProvider>,
  )
  await screen.findByTestId('work-builder')
}
/** From the first step to the third, with one save on the way */
const begin = async () => {
  await press('builder-type-research')
  await press('builder-next')
  await at('text')
  type('builder-title', 'Вода в Есиле')
  type('builder-description', LONG)
  await press('builder-next')
}

beforeEach(() => {
  vi.resetAllMocks()
  localStorage.clear()
  files.reset()
  window.scrollTo = vi.fn()
  Element.prototype.scrollIntoView = vi.fn()
  saveWorkDraft.mockResolvedValue({ ok: true, data: { id: WORK, version: '2026-12-20T08:00:00Z' } })
  submitWork.mockResolvedValue({ ok: true, data: { firstSubmit: false } })
  createTeamCall.mockResolvedValue({ ok: true, data: { id: 't-1' } })
})

describe('the first steps', () => {
  it('say at the fields what is wrong, and go to the first one', async () => {
    await open(newWork())
    await press('builder-next')
    expect(screen.getByText(b.errType)).not.toBeNull()
    await waitFor(() => expect(focused()).toBe('builder-type-project'))
    await press('builder-type-research')
    expect(screen.queryByText(b.errType)).toBeNull()
    await press('builder-next')
    await at('text')

    type('builder-title', 'Вода')
    type('builder-description', 'Коротко')
    await press('builder-next')
    expect(errorOf('builder-title')).toBe(b.errTitle)
    expect(errorOf('builder-description')).toBe(ru.errors.description_too_short)
    await waitFor(() => expect(focused()).toBe('builder-title'))
    expect(saveWorkDraft).not.toHaveBeenCalled()
  })

  it('say only what is wrong with a link once one is typed', async () => {
    await open(draftWork({ values: { links: [] } }), 'files')
    await press('builder-next')
    expect(screen.queryByText(ru.errors.file_or_link_required)).not.toBeNull()
    files.wrong = 'projects.builder.linkHttps' // its field says it by itself
    await press('builder-next')
    expect(screen.queryByText(ru.errors.file_or_link_required)).toBeNull()
    expect(title()).toBe(b.steps.files)
  })

  it('begin the draft once, with «Далее» of the second one, and name it in the address', async () => {
    await open(newWork())
    await press('builder-type-research')
    await press('builder-next')
    await at('text')
    type('builder-title', 'Вода в Есиле')
    type('builder-description', LONG)
    expect(saveWorkDraft).not.toHaveBeenCalled()
    let answer: (answer: Awaited<ReturnType<typeof SaveDraft>>) => void
    saveWorkDraft.mockReturnValueOnce(new Promise((resolve) => void (answer = resolve)))
    await press('builder-next')
    await press('builder-next') // a second tap while the line is slow
    expect(title()).toBe(b.steps.text)
    expect(textOf(by('save-line'))).toBe(b.saving)
    await act(async () => answer({ ok: true, data: { id: WORK, version: 'v1' } }))
    await at('subject')
    expect(inputs()).toEqual([
      expect.objectContaining({ type: 'research', title: 'Вода в Есиле', description: LONG, visibility: 'school' }),
    ])
    expect(window.location.hash).toBe(`#draft=${WORK}&step=subject`)
  })

  it('stay with everything that was typed when it cannot be saved', async () => {
    saveWorkDraft.mockRejectedValueOnce(new TypeError('Failed to fetch'))
    await open(newWork())
    await begin()
    expect([title(), textOf(by('save-line'))]).toEqual([b.steps.text, b.saveFailed])
    expect(by('builder-title').value).toBe('Вода в Есиле')
    await press('builder-next')
    await at('subject')
    expect(inputs()[1]).toMatchObject({ lostTitles: ['Вода в Есиле'] }) // the first one may have arrived
  })
})

describe('the steps of a draft', () => {
  it('ask for a subject, and for a file or a link', async () => {
    await open(draftWork({ values: { subject: '', links: [] } }), 'subject')
    await press('builder-next')
    await waitFor(() => expect(focused()).toBe('builder-subject'))
    expect(title()).toBe(b.steps.subject)
    fireEvent.click(by('builder-subject'))
    fireEvent.click(screen.getByRole('radio', { name: ru.common.subjects.chemistry }))
    await press('builder-next')
    await at('files')
    await press('builder-next')
    expect(textOf(by('files'))).toContain(ru.errors.file_or_link_required)
    files.typed = GITHUB // typed, but not added yet
    await press('builder-next')
    await at('team')
    expect(inputs().at(-1)).toMatchObject({ links: [GITHUB] })
  })

  it('do not stop somebody of a team for want of a file: another one may have added it', async () => {
    await open(draftWork({ values: { links: [] }, withOthers: true }), 'files')
    await press('builder-next')
    await at('team')
  })

  it('save a link as soon as it is in the list, not 5 seconds later', async () => {
    await open(draftWork({ values: { links: [] } }), 'files')
    await act(async () => files.link([GITHUB]))
    const saved = { id: WORK, version: VERSION, links: [GITHUB] }
    await waitFor(() => expect(inputs()).toEqual([saved])) // it waits for 1 second
  })

  it('go on while files are on their way, and keep the list on the page', async () => {
    await open(draftWork({ values: { links: [] } }), 'files')
    const list = by('files')
    await hear({ busy: true })
    await press('builder-next')
    await at('team')
    expect(by('files')).toBe(list) // the same one: a new one would cancel them
    expect(list.closest('[hidden]')).not.toBeNull()
  })

  it('a hackathon has chosen the type, and asks for no subject', async () => {
    const hackathon = { id: 'h-1', title: 'Smart City' }
    await open(newWork({ hackathon, values: { type: 'project' } }))
    expect(by('builder-type-research').disabled).toBe(true)
    await close()
    expect(router.replace).toHaveBeenCalledWith('/hackathons/h-1')
  })
})

describe('the team', () => {
  const role = (name: string) => press(screen.getByRole('button', { name }))
  const atTeam = async () => {
    await open(draftWork(), 'team')
    await press('builder-team-toggle')
  }

  it('is made with «Далее», once, and the builder goes on', async () => {
    await atTeam()
    expect(by('teamcall-name').value).toBe('Вода в Есиле')
    await press('builder-next')
    expect(createTeamCall).not.toHaveBeenCalled() // whom do they look for?
    expect(title()).toBe(b.steps.team)
    await role(ru.teams.role.designer)
    await press('builder-next')
    await at('privacy')
    expect(createTeamCall).toHaveBeenCalledExactlyOnceWith(
      expect.objectContaining({ workId: WORK, context: 'work', stay: true, name: 'Вода в Есиле' }),
    )
    expect(by('builder-signature-anonymous').disabled).toBe(true)
    await press('builder-back')
    await at('team')
    expect(textOf(by('builder-team-ready'))).toContain('Вода в Есиле')
    await press('builder-next')
    await at('privacy')
    expect(createTeamCall).toHaveBeenCalledOnce()
  })

  it('stays with what was typed when the server refuses', async () => {
    createTeamCall.mockResolvedValue(no('projects.builder.anonymousNoTeam'))
    await atTeam()
    await role(ru.teams.role.designer)
    await press('builder-next')
    expect(title()).toBe(b.steps.team)
    expect(screen.getByText(b.anonymousNoTeam)).not.toBeNull()
    expect(by('teamcall-name').value).toBe('Вода в Есиле')
  })
})

describe('sending', () => {
  const confirm = () => press('submit-sheet-confirm')

  it('asks first, then says that the work is with the teachers', async () => {
    await open(draftWork({ values: { reviewerId: TEACHER } }), 'check')
    await press('builder-submit')
    expect(textOf(by('submit-sheet'))).toContain('Проверит: Елена П.')
    expect(submitWork).not.toHaveBeenCalled()
    await confirm()
    await screen.findByTestId('work-sent')
    expect(submitWork).toHaveBeenCalledExactlyOnceWith({
      workId: WORK,
      version: VERSION,
      reviewerId: TEACHER,
      noSurnameConfirmed: false,
    })
    expect(document.activeElement?.tagName).toBe('H1')
    expect(textOf(document.activeElement)).toBe(t.sent.title)
    expect(screen.queryByText(t.sent.firstTitle)).toBeNull()
  })

  it('goes to the teacher who was picked before a reload, and forgets the choice once it is sent', async () => {
    await open(draftWork(), 'privacy')
    await press('builder-reviewer')
    fireEvent.click(screen.getByRole('radio', { name: /Елена П\./ }))
    cleanup()

    await open(draftWork(), 'check')
    expect(textOf(by('work-builder'))).toContain('Елена П.')
    await press('builder-submit')
    expect(textOf(by('submit-sheet'))).toContain('Проверит: Елена П.')
    await confirm()
    await screen.findByTestId('work-sent')
    expect(submitWork).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({ reviewerId: TEACHER }))
    expect(localStorage).toHaveLength(0)
  })

  it('celebrates the first one ever', async () => {
    submitWork.mockResolvedValue({ ok: true, data: { firstSubmit: true } })
    await open(draftWork(), 'check')
    await press('builder-submit')
    await confirm()
    expect(await screen.findByText(t.sent.firstTitle)).not.toBeNull()
  })

  it('lists every mistake, has the focus there and leads to each', async () => {
    files.wrong = 'projects.builder.linkHttps'
    await open(draftWork({ values: { title: 'Во', subject: '', links: [] } }), 'check')
    await press('builder-submit')
    expect(errors()).toBe(
      ['Проверь поля: 3', b.errTitle, b.errSubject, b.linkHttps].join(''), // no word about a missing file
    )
    await waitFor(() => expect(focused()).toBe('error-summary'))
    expect(asks('submit-sheet')).toBe(false)

    await press(within(by('error-summary')).getByRole('link', { name: b.errSubject }))
    await at('subject')
    await waitFor(() => expect(focused()).toBe('builder-subject'))
    expect(window.location.hash).toContain('step=subject&from=check')
  })

  it('needs the word that the files show no surname, unless the name is there anyway', async () => {
    await open(draftWork({ files: [file('a')] }), 'check')
    await press('builder-submit')
    expect(errors()).toContain(b.noSurnameRequired)
    fireEvent.click(by('builder-no-surname'))
    expect(errors()).toBe('')
    await press('builder-submit')
    await confirm()
    expect(submitWork).toHaveBeenCalledWith(expect.objectContaining({ noSurnameConfirmed: true }))
  })

  it('shows that question too when only the server knows of a file', async () => {
    submitWork.mockResolvedValueOnce(no('projects.builder.noSurnameRequired', 'noSurname'))
    await open(draftWork(), 'check')
    expect(maybe('builder-no-surname')).toBeNull()
    await press('builder-submit')
    await confirm()
    expect(errors()).toContain(b.noSurnameRequired)
    fireEvent.click(by('builder-no-surname'))
    await press('builder-submit')
    await confirm()
    await screen.findByTestId('work-sent')
  })

  it('waits for files that are on their way, and does not leave one behind that failed', async () => {
    await open(draftWork(), 'check')
    await hear({ busy: true })
    await press('builder-submit')
    expect([asks('submit-sheet'), errors()]).toEqual([false, ''])
    expect(screen.getAllByText(b.uploading).length).toBeGreaterThan(1) // in the summary, and as the answer
    files.failed = true
    await hear({ busy: false })
    await press('builder-submit')
    expect(errors()).toBe(`Проверь поля: 1${ru.hackathons.fileFailed}`)
    files.failed = false
    await hear({ files: [], usedBytes: 1 })
    expect(errors()).toBe('')
  })

  it('leads to the work when it was sent from somewhere else', async () => {
    submitWork.mockResolvedValue(no('errors.invalid_transition'))
    await open(draftWork(), 'check')
    await press('builder-submit')
    await confirm()
    await waitFor(() => expect(router.replace).toHaveBeenCalledWith(`/projects/${WORK}`))
  })
})

describe('a text that somebody of the team has changed, too', () => {
  const theirs = 'Вода в Есиле и в Нуре'
  /** Mine is typed, and the answer to the save on the way to the next step brings theirs */
  const both = async () => {
    const form = draftWork()
    const newer = rowOf(form, { title: theirs })
    saveWorkDraft.mockResolvedValueOnce({ ok: true, data: { id: WORK, version: 'v2', newer } })
    await open(form, 'text')
    type('builder-title', 'Вода в Ишиме')
    await press('builder-next')
    await at('subject')
    expect(textOf(by('save-line'))).toBe(b.chooseTitle)
  }
  const back = async () => {
    await press('builder-back')
    await at('text')
  }

  it('waits at its field, and the builder does not go on from there without an answer', async () => {
    await both()
    await back()
    expect(textOf(by('other-text'))).toBe(theirs)
    expect(by('builder-title').value).toBe('Вода в Ишиме')
    await press('builder-next')
    expect(title()).toBe(b.steps.text)
    expect(errorOf('builder-title')).toBe(b.chooseTitle)
    await waitFor(() => expect(focused()).toBe('builder-title'))

    await press('other-text-theirs')
    expect([by('builder-title').value, maybe('other-title'), focused()]).toEqual([theirs, null, 'builder-title'])
    expect(screen.queryByText(b.chooseTitle)).toBeNull()
    saveWorkDraft.mockClear()
    await press('builder-next')
    await at('subject')
    expect(saveWorkDraft).not.toHaveBeenCalled() // it is what the database has
  })

  it('stays mine when I say so, and is saved on top of the newer version', async () => {
    await both()
    await back()
    await press('other-text-mine')
    await press('builder-next')
    await at('subject')
    expect(inputs().at(-1)).toEqual({ id: WORK, version: 'v2', title: 'Вода в Ишиме' })
  })

  it('is listed among the mistakes on the last step, and leads to the field', async () => {
    await both()
    for (const step of ['files', 'team', 'privacy', 'check'] as const) {
      await press('builder-next')
      await at(step)
    }
    await press('builder-submit')
    expect(errors()).toBe(`Проверь поля: 1${b.chooseTitle}`)
    await press(within(by('error-summary')).getByRole('link', { name: b.chooseTitle }))
    await at('text')
    await waitFor(() => expect(focused()).toBe('builder-title'))
    expect(submitWork).not.toHaveBeenCalled()
  })
})

it('gives way to the page of the work when that can no longer be changed, and keeps the text', async () => {
  saveWorkDraft.mockResolvedValue(no('errors.forbidden')) // sent from another tab, or deleted
  await open(draftWork(), 'text')
  type('builder-title', 'Поздняя правка')
  await press('builder-next')
  await waitFor(() => expect(router.replace).toHaveBeenCalledExactlyOnceWith(`/projects/${WORK}`))
  expect(localStorage.getItem(`qadam:work:${ME}:${WORK}`)).toContain('Поздняя правка')
})

describe('the way out', () => {
  it('is open while nothing would be lost', async () => {
    await open(newWork())
    await press('builder-type-research')
    await close()
    expect(asks('builder-leave')).toBe(false)
    expect(router.replace).toHaveBeenCalledWith('/projects')
  })

  it('asks before something typed is lost, and forgets it when that is the answer', async () => {
    await open(newWork())
    await press('builder-type-research')
    await press('builder-next')
    await at('text')
    type('builder-title', 'Не сохранять')
    await close()
    expect(asks('builder-leave')).toBe(true)
    await press(screen.getByRole('button', { name: b.leaveWithoutSaving }))
    await waitFor(() => expect(router.replace).toHaveBeenCalledWith('/projects'))
    expect(saveWorkDraft).not.toHaveBeenCalled()
    expect(localStorage).toHaveLength(0)
  })

  it('«Сохранить и выйти» goes to the field that cannot be saved', async () => {
    await open(draftWork(), 'text')
    type('builder-title', 'Во')
    await close()
    await press(screen.getByRole('button', { name: b.saveAndLeave }))
    await waitFor(() => expect(focused()).toBe('builder-title'))
    expect(errorOf('builder-title')).toBe(b.errTitle)
    expect(router.replace).not.toHaveBeenCalled()
    type('builder-title', 'Вода в Ишиме')
    await close()
    await press(screen.getByRole('button', { name: b.saveAndLeave }))
    await waitFor(() => expect(router.replace).toHaveBeenCalledWith('/projects?seg=works&chip=mine'))
    expect(inputs().at(-1)).toMatchObject({ title: 'Вода в Ишиме' })
  })

  it('«Сохранить черновик» waits for files, and stays when one has not arrived', async () => {
    await open(draftWork(), 'check')
    await hear({ busy: true })
    await press('builder-save-draft')
    expect(router.replace).not.toHaveBeenCalled()
    files.failed = true
    await hear({ busy: false })
    await at('files')
    expect(textOf(by('files'))).toContain(ru.hackathons.fileFailed)
    files.failed = false
    await press('builder-next')
    await at('check')
    await press('builder-save-draft')
    await waitFor(() => expect(router.replace).toHaveBeenCalledWith('/projects?seg=works&chip=mine'))
  })
})
