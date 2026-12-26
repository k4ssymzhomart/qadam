import { act, fireEvent, screen, waitFor, within } from '@testing-library/react'
import { useEffect, useImperativeHandle, useState, type Ref } from 'react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { ToastProvider, Toaster } from '@/components/ui/toast'
import type { submitFinalMaterials as Submit } from '@/features/hackathons/actions'
import type { saveWorkDraft as SaveDraft } from '@/features/works/actions'
import type { FileManagerHandle, FilesChange } from '@/features/works/components/file-manager'
import { DRAFT_FIELDS, pickFields } from '@/features/works/draft-copy'
import type { WorkForm, WorkLink } from '@/features/works/types'
import ru from '../../../messages/ru.json'
import { textOf } from '../p3/text-of'
import { inIntl, renderWithIntl } from '../render'

// The final materials of a team (P4-S15): who may send, what has to be right before, and that nothing typed gets lost.
const submitFinalMaterials = vi.fn<typeof Submit>()
const saveWorkDraft = vi.fn<typeof SaveDraft>()
vi.mock('@/features/hackathons/actions', () => ({ submitFinalMaterials }))
vi.mock('@/features/works/actions', () => ({ saveWorkDraft }))
const router = { replace: vi.fn(), push: vi.fn(), back: vi.fn(), refresh: vi.fn() }
vi.mock('next/navigation', async (original) => ({
  ...(await original<typeof import('next/navigation')>()),
  useRouter: () => router,
}))

/** Files have tests of their own (works/file-manager.test.tsx): here only what the sheet hears about them. */
let files: {
  say: (change: Partial<FilesChange>) => void
  typedLink: WorkLink | null
  wrongLink: boolean
  failed: boolean
}
type ManagerProps = {
  links: WorkLink[]
  onLinksChange: (links: WorkLink[]) => void
  onChange: (state: FilesChange) => void
  readOnly: boolean
  error?: string
  ref: Ref<FileManagerHandle>
}
function FileManager({ links, onLinksChange, onChange, readOnly, error, ref }: ManagerProps) {
  useEffect(() => {
    files.say = (change) => onChange({ files: [], hasCover: false, usedBytes: 0, busy: false, ...change })
  })
  useImperativeHandle(ref, () => ({
    takeLink: () => {
      if (files.wrongLink) return null
      if (!files.typedLink) return links
      const all = [...links, files.typedLink]
      files.typedLink = null
      onLinksChange(all)
      return all
    },
    wrongLink: () => null,
    failed: () => files.failed,
  }))
  return (
    <div data-testid="files" data-read-only={readOnly}>
      {links.map(({ label }) => label).join()}
      {error && (
        <button type="button" data-invalid="true">
          {error}
        </button>
      )}
    </div>
  )
}
vi.mock('@/features/works/components/file-manager', () => ({ FileManager }))
/** Whoever has the sheet open is still signed in */
vi.mock('@/lib/supabase/client', () => ({
  createClient: () => ({
    auth: { getSession: async () => ({ data: { session: { user: { id: 'me' } } }, error: null }) },
  }),
}))
const { MaterialsSheet } = await import('@/features/hackathons/components/materials-sheet')

const t = ru.hackathons
const b = ru.projects.builder
const WORK = '50000000-0000-4000-a000-000000000001'
const GITHUB: WorkLink = { url: 'https://github.com/eco/air', label: 'github.com', kind: 'repo' }
const TEXT =
  'Мы собрали датчик пыли из доступных деталей и карту, на которой видно, где в городе дышать труднее. '.repeat(2)
const formOf = (values: Partial<WorkForm['values']> = {}, saved = 0, over: Partial<WorkForm> = {}): WorkForm =>
  ({
    viewerId: 'me',
    values: {
      id: WORK,
      type: 'project',
      title: 'Материалы · Eco',
      description: '',
      subject: '',
      tags: [],
      links: [],
      visibility: 'school',
      authorDisplay: 'pseudonym',
      reviewerId: null,
      ...values,
    },
    version: '2026-12-20T07:00:00Z',
    files: Array.from({ length: saved }, (_, i) => ({ id: `f-${i}` })),
    hasCover: false,
    usedBytes: 0,
    hackathon: { id: 'h-1', title: 'Smart City Hack' },
    young: false,
    ...over,
  }) as unknown as WorkForm
type Change = { form?: WorkForm; isLead?: boolean; submittedAt?: string | null; taken?: boolean }

function Page({ form = formOf(), isLead = true, submittedAt = null, taken = true }: Change) {
  const [open, setOpen] = useState(true)
  const [there, setThere] = useState(true)
  return (
    <ToastProvider>
      {there && (
        <MaterialsSheet
          open={open}
          onClose={() => setOpen(false)}
          onAfterClose={() => setThere(false)}
          hackathonId="h-1"
          team={{ id: 'eco', isLead, submittedAt }}
          form={form}
          taken={taken}
          submitUntil="21 дек., 16:00"
        />
      )}
      <Toaster />
    </ToastProvider>
  )
}
const show = (change: Change = {}) => {
  const { rerender, unmount } = renderWithIntl(<Page {...change} />)
  return { rerender: (next: Change) => rerender(inIntl(<Page {...next} />)), unmount }
}
const by = <E extends HTMLElement = HTMLElement>(id: string) => screen.getByTestId<E>(id)
const has = (id: string) => screen.queryByTestId(id) !== null
const press = async (target: string | HTMLElement) => {
  fireEvent.click(typeof target === 'string' ? by(target) : target)
  await act(async () => {})
}
const write = (value: string) => fireEvent.change(by('materials-description'), { target: { value } })
const hear = (change: Partial<FilesChange>) => act(() => files.say(change))
const said = () => screen.queryAllByTestId('sheet-message').map(textOf)
const asks = () => has('materials-confirm') && by<HTMLDialogElement>('materials-confirm').open
const confirm = () => press(within(by('materials-confirm')).getByTestId('confirm-sheet-confirm'))
const no = (key: string, field?: string) => ({ ok: false as const, error: { key, ...(field && { field }) } })
/** Everything is there, only the question is missing */
const READY: Change = { form: formOf({ description: TEXT, links: [GITHUB] }) }

beforeEach(() => {
  vi.resetAllMocks()
  localStorage.clear()
  files = { say: () => {}, typedLink: null, wrongLink: false, failed: false }
  saveWorkDraft.mockResolvedValue({ ok: true, data: { id: WORK, version: '2026-12-20T08:00:00Z' } } as never)
  submitFinalMaterials.mockResolvedValue({ ok: true, data: undefined } as never)
})

describe('who may do what', () => {
  it('everybody adds, only the lead sends', async () => {
    const { rerender } = show({ isLead: false })
    expect(has('materials-submit')).toBe(false)
    expect(screen.queryByText(t.onlyLeadSubmits)).not.toBeNull()
    expect(by('files').dataset.readOnly).toBe('false')
    hear({ files: [{ id: 'f' } as never] })
    expect(has('builder-no-surname')).toBe(false) // it is the lead who confirms
    rerender({ isLead: true })
    expect(has('materials-submit')).toBe(true)
  })
})

describe('sending', () => {
  it('says what is missing, one below the other, and starts at the first', async () => {
    show()
    await press('materials-submit')
    expect(screen.queryByText(ru.errors.file_or_link_required)).not.toBeNull()
    expect(screen.queryByText(ru.errors.description_too_short)).not.toBeNull()
    expect(asks()).toBe(false)
    await waitFor(() => expect(textOf(document.activeElement)).toBe(ru.errors.file_or_link_required))

    write(TEXT)
    expect(screen.queryByText(ru.errors.description_too_short)).toBeNull()
    hear({ files: [{ id: 'f' } as never] })
    expect(screen.queryByText(ru.errors.file_or_link_required)).toBeNull()
    await press('materials-submit')
    expect(screen.queryByText(b.noSurnameRequired)).not.toBeNull()
    await press('builder-no-surname')
    await press('materials-submit')
    expect(asks()).toBe(true)
  })

  it('does not ask for the surname when the team signs with its name', async () => {
    show({ form: formOf({ description: TEXT, authorDisplay: 'name' }, 1) })
    expect(has('builder-no-surname')).toBe(false)
    await press('materials-submit')
    expect(asks()).toBe(true)
  })

  it('asks for it under a name, too, when outsiders are not to read it (grades 5–8)', async () => {
    const form = (visibility: 'school' | 'public') =>
      formOf({ description: TEXT, authorDisplay: 'name', visibility }, 1, { young: true })
    const { unmount } = show({ form: form('school') })
    expect(has('builder-no-surname')).toBe(false)
    unmount()
    show({ form: form('public') })
    await press('materials-submit')
    expect(screen.queryByText(b.noSurnameRequired)).not.toBeNull()
    await press('builder-no-surname')
    await press('materials-submit')
    expect(asks()).toBe(true)
  })

  it('asks a lead who is not the author about the surname of the author', async () => {
    show({ form: formOf({ description: TEXT }, 1, { signature: null }) })
    expect(screen.getByLabelText(ru.projects.noSurnameAuthor)).toBe(screen.getByTestId('builder-no-surname'))
    await press('materials-submit')
    expect(screen.queryByText(b.noSurnameAuthorRequired)).not.toBeNull()
  })

  it('saves first, then sends, once the lead has confirmed', async () => {
    show()
    write(TEXT)
    files.typedLink = GITHUB // typed, but «Добавить ссылку» was not pressed
    await press('materials-submit')
    expect(textOf(by('files'))).toBe('github.com')
    expect(textOf(by('materials-confirm'))).toContain(t.submitConfirm)
    expect(submitFinalMaterials).not.toHaveBeenCalled()
    await confirm()
    await waitFor(() => expect(submitFinalMaterials).toHaveBeenCalledOnce())
    expect(submitFinalMaterials).toHaveBeenCalledWith({
      hackathonId: 'h-1',
      teamId: 'eco',
      workId: WORK,
      version: '2026-12-20T08:00:00Z',
      noSurnameConfirmed: false,
    })
    expect(saveWorkDraft.mock.lastCall![0]).toMatchObject({ id: WORK, description: TEXT, links: [GITHUB] })
    expect(saveWorkDraft.mock.invocationCallOrder.at(-1)!).toBeLessThan(
      submitFinalMaterials.mock.invocationCallOrder[0]!,
    )
    await waitFor(() => expect(has('materials-sheet')).toBe(false))
  })

  it('waits for files, and does not leave one behind that did not arrive', async () => {
    show(READY)
    hear({ busy: true })
    await press('materials-submit')
    expect(said()).toEqual([b.uploading])
    hear({ busy: false })
    files.failed = true
    await press('materials-submit')
    expect(said()).toContain(t.fileFailed)
    expect(asks()).toBe(false)
    files.failed = false
    await press('materials-submit')
    expect(asks()).toBe(true)
  })

  it('stops at a link that is none', async () => {
    show(READY)
    files.wrongLink = true
    await press('materials-submit')
    expect(asks()).toBe(false)
  })

  it('sends nothing that could not be saved', async () => {
    saveWorkDraft.mockResolvedValue(no('errors.generic') as never)
    show(READY)
    write(`${TEXT}!`)
    await press('materials-submit')
    await confirm()
    await waitFor(() => expect(said()).toEqual([b.saveFailed]))
    expect(submitFinalMaterials).not.toHaveBeenCalled()
    expect(asks()).toBe(true) // the same tap can be tried again
    saveWorkDraft.mockResolvedValue({ ok: true, data: { id: WORK, version: '2026-12-20T08:00:01Z' } } as never)
    await confirm()
    await waitFor(() => expect(submitFinalMaterials).toHaveBeenCalledOnce())
  })
})

describe('two people of the team at once', () => {
  const theirs = `${TEXT}Датчиков уже пять.`
  /** The next save hears that somebody else was faster */
  const newer = (form: WorkForm, changed: object) => {
    const data = { id: form.values.id, version: 'v2', newer: { ...pickFields(form.values, DRAFT_FIELDS), ...changed } }
    saveWorkDraft.mockResolvedValueOnce({ ok: true, data } as never)
  }

  it('one text: the lead chooses which one is handed in', async () => {
    newer(READY.form!, { description: theirs })
    show(READY)
    write(`${TEXT}И карта.`)
    fireEvent.blur(by('materials-description'))
    await waitFor(() => expect(textOf(by('other-text'))).toBe(theirs))
    await press('materials-submit')
    expect(asks()).toBe(false)
    expect(screen.queryAllByText(b.chooseDescription)).not.toEqual([])

    await press('other-text-theirs')
    expect(by<HTMLTextAreaElement>('materials-description').value).toBe(theirs)
    expect(document.activeElement).toBe(by('materials-description'))
    expect(has('other-text')).toBe(false)
    await press('materials-submit')
    await confirm()
    await waitFor(() => expect(submitFinalMaterials).toHaveBeenCalledOnce())
    expect(submitFinalMaterials.mock.lastCall![0]).toMatchObject({ workId: WORK, version: 'v2' })
  })

  it('the only file may be one that a teammate has just added: the server looks', async () => {
    submitFinalMaterials.mockResolvedValueOnce(no('errors.file_or_link_required', 'files') as never)
    show({ form: formOf({ description: TEXT }, 0, { withOthers: true }) })
    await press('materials-submit')
    expect([asks(), screen.queryByText(ru.errors.file_or_link_required)]).toEqual([true, null])
    await confirm()
    await waitFor(() => expect(asks()).toBe(false))
    expect(textOf(by('files'))).toBe(ru.errors.file_or_link_required) // there is none after all
    await press('materials-submit')
    await confirm()
    await waitFor(() => expect(has('materials-sheet')).toBe(false))
    expect(submitFinalMaterials).toHaveBeenCalledTimes(2)
  })

  it('a change that the lead has not seen is not handed in', async () => {
    submitFinalMaterials.mockResolvedValueOnce(no('projects.builder.draftChanged') as never)
    newer(READY.form!, { description: theirs })
    show(READY)
    await press('materials-submit')
    await confirm()
    await waitFor(() => expect(asks()).toBe(false))
    expect(said()).toEqual([b.draftChanged])
    expect(by<HTMLTextAreaElement>('materials-description').value).toBe(theirs)
    expect(submitFinalMaterials).toHaveBeenCalledOnce()
  })

  it('a title that waits in the editor holds nothing up: it is not on this page', async () => {
    const mine = { base: { title: 'Материалы · Eco' }, typed: { title: 'Датчик пыли' }, sent: [], lost: [], v: 1 }
    localStorage.setItem(`qadam:work:me:${WORK}`, JSON.stringify(mine))
    show({ form: formOf({ description: TEXT, links: [GITHUB], title: 'Воздух' }) })
    await press('materials-submit')
    await confirm()
    await waitFor(() => expect(submitFinalMaterials).toHaveBeenCalledOnce())
  })
})

describe('a refusal', () => {
  const send = async (change: Change = READY) => {
    show(change)
    await press('materials-submit')
    await confirm()
  }

  it('keeps the question after a lost answer only', async () => {
    submitFinalMaterials.mockRejectedValueOnce(new TypeError('Failed to fetch'))
    await send()
    await waitFor(() => expect(said()).toEqual([ru.errors.generic]))
    expect(asks()).toBe(true)
    submitFinalMaterials.mockResolvedValue(no('errors.submission_closed') as never)
    await confirm()
    await waitFor(() => expect(asks()).toBe(false))
    await waitFor(() => expect(said()).toEqual([t.closed]))
    expect(has('materials-sheet')).toBe(true)
  })

  it.each([
    ['a teammate has just added a file', READY],
    [
      'the author has just signed with a name that outsiders are not to read',
      { form: formOf({ description: TEXT, authorDisplay: 'name', visibility: 'public' }, 1) },
    ],
  ])('stands at its field, also at a box that was not there yet: %s', async (_, change) => {
    submitFinalMaterials.mockResolvedValue(no('projects.builder.noSurnameRequired', 'noSurname') as never)
    await send(change)
    await waitFor(() => expect(has('builder-no-surname')).toBe(true))
    expect(screen.queryByText(b.noSurnameRequired)).not.toBeNull()
    expect(said()).toEqual([])
    await waitFor(() => expect(document.activeElement).toBe(by('builder-no-surname')))

    // From now on the sheet asks by itself
    await press('materials-submit')
    expect(asks()).toBe(false)
    await press('builder-no-surname')
    await press('materials-submit')
    expect(asks()).toBe(true)
  })
})

describe('when the materials are no longer taken', () => {
  it('shows what was handed in, and names a text that came too late', async () => {
    const { rerender } = show({ isLead: false })
    write('Дописываю в последний момент')
    saveWorkDraft.mockResolvedValue(no('errors.forbidden') as never)
    fireEvent.blur(by('materials-description'))
    // Refused: the page is read again and knows that the lead was faster
    await waitFor(() => expect(router.refresh).toHaveBeenCalledOnce())
    rerender({ isLead: false, taken: false, submittedAt: '20 дек., 17:42' })
    expect(textOf(by('materials-sheet'))).toContain('Материалы отправлены · 20 дек., 17:42')
    expect(textOf(by('materials-problem'))).toBe(t.textLeftOut)
    expect(by<HTMLTextAreaElement>('materials-description').readOnly).toBe(true)
    expect(by('files').dataset.readOnly).toBe('true')
    expect(has('materials-saved')).toBe(false)
  })

  it('says that the time is over and offers nothing but to close', async () => {
    const { rerender } = show(READY)
    rerender({ ...READY, taken: false })
    expect(textOf(by('materials-closed'))).toBe(t.closed)
    expect(textOf(by('materials-problem'))).toBe('') // everything is saved
    expect(has('materials-submit')).toBe(false)
    await press(within(by('materials-sheet')).getAllByRole('button', { name: ru.ui.close }).at(-1)!)
    await waitFor(() => expect(has('materials-sheet')).toBe(false))
  })
})

describe('closing', () => {
  const close = () => press(within(by('materials-sheet')).getAllByRole('button', { name: ru.ui.close })[0]!)

  it('asks while a file is on its way', async () => {
    show()
    hear({ busy: true })
    await close()
    expect(textOf(by('materials-stop'))).toContain(t.stopUpload.title)
    await press(within(by('materials-stop')).getByTestId('confirm-sheet-cancel'))
    await waitFor(() => expect(has('materials-stop')).toBe(false))
    expect(has('materials-sheet')).toBe(true)

    await close()
    await press(within(by('materials-stop')).getByTestId('confirm-sheet-confirm'))
    await waitFor(() => expect(has('materials-sheet')).toBe(false))
  })

  it('saves what was typed without a question', async () => {
    show()
    write('Первая мысль')
    await close()
    await waitFor(() => expect(has('materials-sheet')).toBe(false))
    await waitFor(() => expect(saveWorkDraft).toHaveBeenCalledOnce())
    expect(saveWorkDraft.mock.lastCall![0]).toMatchObject({ id: WORK, description: 'Первая мысль' })
  })
})
