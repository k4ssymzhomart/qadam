import { act, fireEvent, screen, waitFor, within, type RenderOptions } from '@testing-library/react'
import { useState, type FormEvent, type ReactNode } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { ToastProvider, Toaster } from '@/components/ui/toast'
import type { EditableFile, WorkLink } from '@/features/works/types'
import { formatFileSize } from '@/lib/dates'
import type { ActionResult } from '@/lib/errors'
import ru from '../../../messages/ru.json'
import { textOf } from '../p3/text-of'
import { renderWithIntl } from '../render'
import { createClient, FakeXhr, removeObjects, resetStorage, settle, VIEWER } from './fake-storage'

// Files and links of a work as a student meets them (P4-S2): the words, the focus and what the page is told. How files
// travel is the matter of file-queue.test.ts and upload.test.ts.
const action = <T = undefined,>() => vi.fn<(input: Record<string, unknown>) => Promise<ActionResult<T>>>()
const actions = {
  attachWorkFile: action<{ id: string }>(),
  renameWorkFile: action(),
  reorderWorkFiles: action(),
  removeWorkFile: action(),
  setWorkCover: action(),
  getWorkFileUrl: action<{ url: string }>(),
}
vi.mock('@/features/works/actions', () => actions)
vi.mock('@/features/works/compress', () => ({
  compressImage: async () => new Blob(['jpeg'], { type: 'image/jpeg' }),
  PhotoError: class extends Error {},
}))
vi.mock('@/lib/supabase/client', () => ({ createClient }))
const { FileManager } = await import('@/features/works/components/file-manager')
type Props = Parameters<typeof FileManager>[0]
type FilesChange = import('@/features/works/components/file-manager').FilesChange
type Handle = import('@/features/works/components/file-manager').FileManagerHandle

const t = ru.projects.files
const b = ru.projects.builder
const WORK = '50000000-0000-4000-a000-000000000001'
const no = (key: string, field?: string) => ({ ok: false, error: { key, field } }) as const
const named = (text: string, name: string) => text.replace('{name}', name)

const saved = (id: string, name = `${id}.pdf`): EditableFile => ({
  id,
  position: 1,
  name,
  kind: name.endsWith('.jpg') ? 'image' : 'pdf',
  sizeBytes: 5,
  sizeLabel: '5 Б',
  thumbUrl: null,
})
const link = (label: string): WorkLink => ({ url: `https://${label}/`, label, kind: 'other' })

const onChange = vi.fn<(state: FilesChange) => void>()
let manager: Handle | null
let links: WorkLink[]
function Page(props: Partial<Props>) {
  const [all, setAll] = useState(props.links ?? [])
  return (
    <ToastProvider>
      <FileManager
        viewerId={VIEWER}
        workId={WORK}
        ensureWork={async () => WORK}
        files={[]}
        hasCover={false}
        usedBytes={0}
        onChange={onChange}
        {...props}
        links={all}
        onLinksChange={(next) => {
          links = next
          setAll(next)
        }}
        ref={(handle) => void (manager = handle)}
      />
      <Toaster />
    </ToastProvider>
  )
}
const show = (props: Partial<Props> = {}, options?: RenderOptions) => {
  links = props.links ?? []
  return renderWithIntl(<Page {...props} />, options)
}
/** Where the final materials of a hackathon are handed in */
const InSheet = ({ children }: { children: ReactNode }) => <dialog open>{children}</dialog>
/** With the heading that a lost focus falls back to: the next row comes before it */
const OnPage = ({ children }: { children: ReactNode }) => (
  <main>
    <h1>Редактирование</h1>
    {children}
  </main>
)

const by = (id: string) => screen.getByTestId(id)
const rows = () => screen.queryAllByTestId('file-row')
const states = () => rows().map((row) => row.dataset.state)
const wait = () => act(settle)
const press = async (element: HTMLElement) => {
  element.focus()
  fireEvent.click(element)
  await wait()
}
const pick = async (...files: File[]) => {
  fireEvent.change(by('builder-file-input'), { target: { files } })
  await wait()
}
const pdf = (name: string, size = 5) =>
  Object.defineProperty(new File(['%PDF-'], name, { type: 'application/pdf' }), 'size', { value: size })
const answer = (n: number, status = 200) =>
  act(async () => {
    FakeXhr.sent[n]!.answer(status)
    await settle()
  })
/** «···» of the row and an entry of its menu, which is a sheet on a phone */
const choose = async (row: number, id: string) => {
  await press(within(rows()[row]!).getByTestId('file-menu'))
  await press(by(id))
}
const chooseButton = () => screen.getByRole('button', { name: t.choose })
const news = () => [...by('file-news').children].map(textOf)

beforeEach(() => {
  resetStorage()
  vi.clearAllMocks()
  let n = 0
  for (const mock of Object.values(actions)) mock.mockReset().mockResolvedValue({ ok: true, data: undefined } as never)
  actions.attachWorkFile.mockImplementation(async () => ({ ok: true, data: { id: `file-${++n}` } }))
  URL.createObjectURL = vi.fn(() => 'blob:thumb')
  URL.revokeObjectURL = vi.fn()
})
afterEach(() => vi.unstubAllGlobals())

describe('files on their way', () => {
  it('shows each with its progress, tells the page and says politely what happened', async () => {
    show()
    await pick(pdf('a.pdf'), pdf('b.pdf'), pdf('c.pdf'))
    expect(states()).toEqual(['uploading', 'uploading', 'queued'])
    expect(textOf(rows()[2])).toContain(t.queued)
    expect(news()).toEqual([t.added.replace('{n}', '3')])
    expect(onChange).toHaveBeenLastCalledWith({ files: [], hasCover: false, usedBytes: 0, busy: true })

    act(() => FakeXhr.sent[0]!.progress(1, 4))
    const bar = screen.getByRole('progressbar', { name: named(t.progress, 'a.pdf') })
    expect(bar.getAttribute('aria-valuenow')).toBe('25')
    const calls = onChange.mock.calls.length
    act(() => FakeXhr.sent[0]!.progress(2, 4))
    expect(onChange).toHaveBeenCalledTimes(calls) // not for every per cent

    await answer(0)
    await answer(1)
    await answer(2)
    expect(states()).toEqual(['done', 'done', 'done'])
    expect(rows().map((row) => row.dataset.id)).toEqual(['file-1', 'file-2', 'file-3'])
    expect(news()).toContain(named(t.uploaded, 'c.pdf'))
    const told = onChange.mock.lastCall![0]
    expect(told).toMatchObject({ usedBytes: 15, busy: false })
    expect(told.files.map(({ id, position }) => [id, position])).toEqual([
      ['file-1', 1],
      ['file-2', 2],
      ['file-3', 3],
    ])
  })

  it('warns that a big file takes a while', async () => {
    show()
    await pick(pdf('a.pdf', 7 * 1024 * 1024))
    expect(textOf(rows()[0])).toContain(b.bigFile)
  })

  it('has the size that the server writes after a reload', async () => {
    const sizes = [1, 1500, 60 * 1024, 102 * 1024, 103 * 1024, 2.46 * 1024 * 1024, 19.96 * 1024 * 1024]
    show()
    await pick(...sizes.map((size, i) => pdf(`${i}.pdf`, Math.round(size))))
    for (const i of sizes.keys()) await answer(i)
    const { files } = onChange.mock.lastCall![0]
    expect(files.map((file) => file.sizeLabel)).toEqual(files.map((file) => formatFileSize(file.sizeBytes, 'ru')))
    expect(files.map((file) => file.sizeLabel)).toEqual([
      '1 кБ',
      '1 кБ',
      '60 кБ',
      '102 кБ',
      '0,1 МБ',
      '2,5 МБ',
      '20 МБ',
    ])
  })

  it('says at once why a file does not come into the work', async () => {
    show()
    await pick(new File(['x'], 'фильм.mov', { type: 'video/quicktime' }), pdf('большой.pdf', 21 * 1024 * 1024))
    const refused = screen.getAllByTestId('file-refused')
    expect(refused.map(textOf)).toEqual([
      `фильм.movЭтот файл не подойдёт: формат MOV не поддерживается. ${t.videoHint}`,
      `большой.pdfЭтот файл не подойдёт: больше 20 МБ. ${t.hintSize}`,
    ])
    expect(refused[0]!.closest('[role="alert"]')).not.toBeNull()
    expect(rows()).toEqual([])
    expect(onChange).not.toHaveBeenCalled()
  })

  it('names the limit once, however many files are too many', async () => {
    show({ files: Array.from({ length: 19 }, (_, i) => saved(`old-${i}`)) })
    await pick(pdf('20.pdf'), pdf('21.pdf'), pdf('22.pdf'))
    expect(rows()).toHaveLength(20)
    expect(screen.getAllByTestId('file-refused').map(textOf)).toEqual([ru.errors.too_many_files])
  })

  it('shows what the database says and tries again', async () => {
    actions.attachWorkFile.mockResolvedValueOnce(no('errors.storage_quota_exceeded'))
    show()
    await pick(pdf('a.pdf'))
    await answer(0)
    expect(states()).toEqual(['error'])
    expect(textOf(rows()[0])).toContain(ru.errors.storage_quota_exceeded)
    expect(news()).toContain(named(t.failedName, 'a.pdf'))
    expect(removeObjects).toHaveBeenCalledWith([FakeXhr.sent[0]!.path])

    await press(screen.getByRole('button', { name: named(t.retryNamed, 'a.pdf') }))
    await answer(1)
    expect(states()).toEqual(['done'])
  })

  it('does not start an attempt without a connection, but says so', async () => {
    show()
    await pick(pdf('a.pdf'))
    const online = vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(false)
    await answer(0, 0)
    act(() => void window.dispatchEvent(new Event('offline')))
    expect(textOf(rows()[0])).toContain(t.failed)
    await press(screen.getByRole('button', { name: named(t.retryNamed, 'a.pdf') }))
    expect(screen.getByText(ru.ui.offlineAction)).not.toBeNull()
    expect(states()).toEqual(['error'])
    online.mockRestore()
  })

  it('takes files that are dropped on the card', async () => {
    show()
    const card = chooseButton().closest('.bg-lilac')!
    fireEvent.dragEnter(card, { dataTransfer: { types: ['Files'], files: [] } })
    expect(screen.getByText(t.drop)).not.toBeNull()
    fireEvent.drop(card, { dataTransfer: { types: ['Files'], files: [pdf('a.pdf')] } })
    await wait()
    expect(screen.queryByText(t.drop)).toBeNull()
    expect(states()).toEqual(['uploading'])
  })

  it('gives up what is on its way when it leaves the page', async () => {
    const page = show()
    await pick(pdf('a.pdf'))
    page.unmount()
    await settle()
    expect(FakeXhr.sent[0]!.aborted).toBe(true)
    expect(removeObjects).toHaveBeenCalledWith([FakeXhr.sent[0]!.path])
  })
})

describe.each([
  ['on a page', OnPage],
  ['in a sheet', InSheet],
])('the focus %s', (_, wrapper) => {
  const cancel = (name: string) => screen.getByRole('button', { name: named(t.cancelUpload, name) })

  it('stays in the list when a file is cancelled, and goes to «Выбрать файлы» after the last one', async () => {
    show({ id: 'files' }, { wrapper })
    await pick(pdf('a.pdf'), pdf('b.pdf'))
    await press(cancel('a.pdf'))
    expect(document.activeElement).toBe(cancel('b.pdf'))
    await press(cancel('b.pdf'))
    expect(rows()).toEqual([])
    expect(document.activeElement).toBe(chooseButton())
    expect(chooseButton().id).toBe('files')
  })

  it('stays on the row when its button changes', async () => {
    show({}, { wrapper })
    await pick(pdf('a.pdf'))
    cancel('a.pdf').focus()
    await answer(0)
    expect(rows()[0]!.contains(document.activeElement)).toBe(true)
  })

  it('goes to the next row when a file is deleted', async () => {
    show({ files: [saved('a'), saved('b')] }, { wrapper })
    await choose(0, 'file-delete')
    await press(by('confirm-sheet-confirm'))
    await waitFor(() => expect(rows()).toHaveLength(1))
    await waitFor(() => expect(rows()[0]!.contains(document.activeElement)).toBe(true))
  })

  it('is not called back when somebody has gone on', async () => {
    show({}, { wrapper })
    await pick(pdf('a.pdf'))
    cancel('a.pdf').focus()
    by('builder-link-input').focus()
    by('builder-link-input').blur()
    await answer(0)
    expect(document.activeElement).toBe(document.body)
  })
})

describe('files in the work', () => {
  it('asks before it deletes one', async () => {
    show({ files: [saved('a'), saved('b')], usedBytes: 10 })
    await choose(0, 'file-delete')
    expect(screen.getByText(t.removeTitle)).not.toBeNull()
    expect(textOf(screen.getByText(named(t.removeBody, 'a.pdf')))).toContain('a.pdf')
    expect(actions.removeWorkFile).not.toHaveBeenCalled()
    await press(by('confirm-sheet-confirm'))
    expect(actions.removeWorkFile).toHaveBeenCalledWith({ fileId: 'a' })
    await waitFor(() => expect(rows()).toHaveLength(1))
    expect(onChange.mock.lastCall![0]).toMatchObject({ files: [{ id: 'b', position: 1 }], usedBytes: 5 })
  })

  it('keeps it when the server refuses', async () => {
    actions.removeWorkFile.mockResolvedValue(no('errors.forbidden'))
    show({ files: [saved('a')] })
    await choose(0, 'file-delete')
    await press(by('confirm-sheet-confirm'))
    expect(screen.getAllByText(ru.errors.forbidden)).not.toEqual([])
    expect(rows()).toHaveLength(1)
    expect(onChange).not.toHaveBeenCalled()
  })

  it('renames one: the type stays, a mistake stands at the field', async () => {
    actions.renameWorkFile.mockResolvedValueOnce(no('projects.builder.errFileName', 'fileName'))
    show({ files: [saved('a', 'Отчёт.pdf')] })
    await choose(0, 'file-rename')
    const field = by('file-rename-input') as HTMLInputElement
    expect(field.value).toBe('Отчёт')
    fireEvent.change(field, { target: { value: '...' } })
    await press(by('file-rename-save'))
    expect(field.getAttribute('aria-invalid')).toBe('true')
    expect(screen.getByText(b.errFileName)).not.toBeNull()

    fireEvent.change(field, { target: { value: 'Итог' } })
    expect(screen.queryByText(b.errFileName)).toBeNull()
    await press(by('file-rename-save'))
    expect(actions.renameWorkFile).toHaveBeenLastCalledWith({ fileId: 'a', fileName: 'Итог' })
    await waitFor(() => expect(textOf(rows()[0])).toContain('Итог.pdf'))
  })

  it('renames one on a step of the builder, which is a form too', async () => {
    const goOn = vi.fn((event: FormEvent) => event.preventDefault())
    const Step = ({ children }: { children: ReactNode }) => <form onSubmit={goOn}>{children}</form>
    show({ files: [saved('a', 'Отчёт.pdf')] }, { wrapper: Step })
    await choose(0, 'file-rename')
    expect(document.querySelector('form form')).toBeNull()
    fireEvent.change(by('file-rename-input'), { target: { value: 'Итог' } })
    await press(by('file-rename-save'))
    expect(actions.renameWorkFile).toHaveBeenCalledWith({ fileId: 'a', fileName: 'Итог' })
    expect(goOn).not.toHaveBeenCalled()
  })

  it('moves one, says its place, and moves it back when the server refuses', async () => {
    show({ files: [saved('a'), saved('b')] })
    const ids = () => rows().map((row) => row.dataset.id)
    await press(within(rows()[0]!).getByTestId('file-menu'))
    expect(screen.queryByTestId('file-up')).toBeNull()
    await press(by('file-down'))
    expect(ids()).toEqual(['b', 'a'])
    expect(news()).toEqual([t.place.replace('{name}', 'a.pdf').replace('{n}', '2').replace('{m}', '2')])

    actions.reorderWorkFiles.mockResolvedValue(no('projects.files.changed'))
    await choose(1, 'file-up')
    expect(ids()).toEqual(['b', 'a'])
    expect(screen.getByText(t.changed)).not.toBeNull()
  })

  it('opens each by its name', () => {
    show({ files: [saved('a'), { ...saved('b', 'Таблица.xlsx'), kind: 'xlsx' }] })
    expect(screen.getByRole('button', { name: named(t.open, 'a.pdf') })).not.toBeNull()
    expect(screen.getByRole('button', { name: named(t.downloadNamed, 'Таблица.xlsx') })).not.toBeNull()
  })
})

describe('the cover', () => {
  it('comes from a picture, and the row says so', async () => {
    show({ files: [saved('a'), saved('photo', 'photo.jpg')] })
    await press(within(rows()[0]!).getByTestId('file-menu'))
    expect(screen.queryByTestId('file-cover')).toBeNull()
    fireEvent.keyDown(document.activeElement!, { key: 'Escape' })
    vi.stubGlobal('fetch', async () => ({ ok: true, blob: async () => new Blob(['jpeg']) }))
    actions.getWorkFileUrl.mockResolvedValue({ ok: true, data: { url: 'https://storage.test/x' } })
    await choose(1, 'file-cover')
    expect(textOf(within(rows()[1]!).getByTestId('file-tag'))).toBe(t.cover)
    await answer(0)
    expect(await screen.findByText(t.coverSet)).not.toBeNull()
    expect(screen.queryByTestId('file-has-cover')).toBeNull() // the row says it
    expect(onChange.mock.lastCall![0]).toMatchObject({ hasCover: true, busy: false })
  })

  it('of an earlier visit can be taken away', async () => {
    show({ hasCover: true })
    const line = within(by('file-has-cover'))
    await press(line.getByRole('button', { name: b.removeCover }))
    expect(actions.setWorkCover).toHaveBeenCalledWith({ workId: WORK, coverPath: null })
    expect(screen.queryByTestId('file-has-cover')).toBeNull()
    expect(document.activeElement).toBe(chooseButton())
  })

  it('is not made where a work needs none, but one that is there can be taken away', async () => {
    show({ files: [saved('photo', 'photo.jpg')], hasCover: true, coverable: false })
    await press(within(rows()[0]!).getByTestId('file-menu'))
    expect(screen.queryByTestId('file-cover')).toBeNull()
    await press(within(by('file-has-cover')).getByRole('button', { name: b.removeCover }))
    expect(actions.setWorkCover).toHaveBeenCalledWith({ workId: WORK, coverPath: null })
  })
})

// R3: the cover is a picture of its own, so deleting its photo does not take it away by itself
describe('the cover of a photo that is deleted', () => {
  const PHOTOS = [saved('photo', 'photo.jpg'), saved('other', 'other.jpg')]
  const question = () => by('confirm-sheet-confirm').closest('dialog')!
  const noQuestion = () => waitFor(() => expect(screen.queryByTestId('confirm-sheet-confirm')).toBeNull())
  const tick = () => screen.queryByTestId('file-delete-cover') as HTMLInputElement | null
  const NONE = { workId: WORK, coverPath: null }

  it('goes too when it was made from it, and the question says so', async () => {
    show({ files: PHOTOS })
    vi.stubGlobal('fetch', async () => ({ ok: true, blob: async () => new Blob(['jpeg']) }))
    actions.getWorkFileUrl.mockResolvedValue({ ok: true, data: { url: 'https://storage.test/x' } })
    await choose(0, 'file-cover')
    await answer(0)
    await choose(0, 'file-delete')
    expect(textOf(question())).toContain(named(t.removeWithCover, 'photo.jpg'))
    expect(tick()).toBeNull()
    await press(by('confirm-sheet-confirm'))
    expect(actions.setWorkCover).toHaveBeenLastCalledWith(NONE)
    expect(rows()).toHaveLength(1)
    expect(screen.queryByTestId('file-has-cover')).toBeNull()
    expect(onChange.mock.lastCall![0]).toMatchObject({ files: [{ id: 'other' }], hasCover: false, busy: false })
  })

  it('of an earlier visit goes with the last picture', async () => {
    show({ files: [saved('a'), PHOTOS[0]!], hasCover: true })
    await choose(0, 'file-delete')
    expect(textOf(question())).not.toMatch(/обложк/i) // it was not made from a document
    await press(by('confirm-sheet-cancel'))
    await noQuestion()
    await choose(1, 'file-delete')
    expect(textOf(question())).toContain(named(t.removeWithCover, 'photo.jpg'))
    await press(by('confirm-sheet-confirm'))
    expect(actions.setWorkCover).toHaveBeenCalledWith(NONE)
    expect(screen.queryByTestId('file-has-cover')).toBeNull()
  })

  it.each([
    ['stays with another picture', false],
    ['goes when somebody wants it', true],
  ])('of an earlier visit %s, and the question says it', async (_, wanted) => {
    show({ files: PHOTOS, hasCover: true })
    await choose(1, 'file-delete')
    fireEvent.click(tick()!)
    await press(by('confirm-sheet-cancel'))
    await noQuestion()
    await choose(0, 'file-delete') // starts anew
    expect(textOf(question())).toContain(named(t.removeBody, 'photo.jpg'))
    expect(textOf(question())).toContain(t.coverStays)
    expect(tick()!.checked).toBe(false)
    if (wanted) fireEvent.click(tick()!)
    await press(by('confirm-sheet-confirm'))
    expect(rows()).toHaveLength(1)
    expect(actions.setWorkCover.mock.calls).toEqual(wanted ? [[NONE]] : [])
    expect(screen.queryByTestId('file-has-cover') === null).toBe(wanted)
  })

  it('is what the page shows when only the photo could be deleted', async () => {
    actions.setWorkCover.mockResolvedValueOnce(no('errors.generic'))
    show({ files: [PHOTOS[0]!], hasCover: true })
    await choose(0, 'file-delete')
    await press(by('confirm-sheet-confirm'))
    expect(rows()).toHaveLength(0)
    expect(within(by('toaster')).getByText(t.coverLeft)).not.toBeNull()
    expect(screen.queryByText(t.removed)).toBeNull()
    await noQuestion()
    await press(within(by('file-has-cover')).getByRole('button', { name: b.removeCover }))
    expect(actions.setWorkCover).toHaveBeenCalledTimes(2)
    expect(screen.queryByTestId('file-has-cover')).toBeNull()
  })

  it('is asked about outside the form of a step, which Enter in a checkbox would send', async () => {
    const Step = ({ children }: { children: ReactNode }) => <form>{children}</form>
    show({ files: PHOTOS, hasCover: true }, { wrapper: Step })
    await choose(0, 'file-delete')
    expect(tick()!.form).toBeNull()
  })
})

describe('links', () => {
  const field = () => by('builder-link-input') as HTMLInputElement
  const type = (value: string) => fireEvent.change(field(), { target: { value } })
  const error = () => document.getElementById(field().getAttribute('aria-describedby') ?? '')

  it('are added with the button or Enter, and leave with ×', async () => {
    show()
    type('https://github.com/star/bot')
    await press(by('builder-link-add'))
    type('https://youtu.be/abc')
    expect(fireEvent.keyDown(field(), { key: 'Enter' })).toBe(false) // a form around it is not sent
    expect(links.map(({ label, kind }) => [label, kind])).toEqual([
      ['github.com', 'repo'],
      ['youtu.be', 'video'],
    ])
    expect(field().value).toBe('')
    expect(news()).toEqual(['github.com', 'youtu.be'].map((name) => named(t.linkAdded, name)))

    const [first] = screen.getAllByTestId('link-row')
    await press(within(first!).getByRole('button', { name: named(t.removeNamed, 'github.com') }))
    expect(links.map(({ label }) => label)).toEqual(['youtu.be'])
    expect(screen.getByTestId('link-row').contains(document.activeElement)).toBe(true)
  })

  it.each([
    ['http://example.kz', [], b.linkHttps],
    ['javascript:alert(1)', [], b.linkHttps],
    ['https://example.kz', [link('example.kz')], b.linkDuplicate],
    ['https://example.kz', Array.from({ length: 10 }, (_, i) => link(`site-${i}.kz`)), b.linksMax],
  ])('refuses %s with its reason', async (typed, existing, reason) => {
    show({ links: existing })
    type(typed)
    await press(by('builder-link-add'))
    expect(textOf(error())).toBe(reason)
    expect(document.activeElement).toBe(field())
    expect(links).toHaveLength(existing.length)
    type(`${typed}/`)
    expect(field().getAttribute('aria-invalid')).not.toBe('true')
  })

  it('are not lost when somebody goes on without adding what they typed', async () => {
    show({ links: [link('example.kz')] })
    let taken: WorkLink[] | null = []
    const take = () => act(() => void (taken = manager!.takeLink()))
    take()
    expect(taken).toEqual(links)
    type('https://github.com/star/bot')
    take()
    expect(taken!.map(({ label }) => label)).toEqual(['example.kz', 'github.com'])
    expect(links).toEqual(taken)
    type('мой сайт')
    take()
    expect(taken).toBeNull()
    expect(document.activeElement).toBe(field())
  })

  it('say why, for a page that lists all its mistakes and leads to them', () => {
    show({ id: 'files-field', links: [link('example.kz')] })
    expect(field().id).toBe('files-field-link')
    expect(manager!.wrongLink()).toBeNull()
    for (const [typed, reason] of [
      ['   ', null],
      ['https://github.com/star/bot', null],
      ['http://github.com', 'projects.builder.linkHttps'],
      ['https://example.kz', 'projects.builder.linkDuplicate'],
    ] as const) {
      type(typed)
      expect(manager!.wrongLink()).toBe(reason)
    }
    expect(field().getAttribute('aria-invalid')).not.toBe('true') // it only asks
  })
})

it('knows of a file that did not arrive until it is there or away', async () => {
  actions.attachWorkFile.mockResolvedValueOnce(no('errors.generic'))
  show()
  await pick(pdf('a.pdf'))
  expect(manager!.failed()).toBe(false)
  await answer(0)
  expect(manager!.failed()).toBe(true)
  await press(within(rows()[0]!).getByRole('button', { name: named(t.retryNamed, 'a.pdf') }))
  expect(manager!.failed()).toBe(false)
  await answer(1)
  expect([states(), manager!.failed()]).toEqual([['done'], false])

  actions.attachWorkFile.mockResolvedValueOnce(no('errors.generic'))
  await pick(pdf('b.pdf'))
  await answer(2)
  expect(manager!.failed()).toBe(true)
  const told = onChange.mock.calls.length
  await press(within(rows()[1]!).getByTestId('file-remove'))
  expect([states(), manager!.failed()]).toEqual([['done'], false])
  expect(onChange).toHaveBeenCalledTimes(told + 1) // the page may still say that something is missing
})

it('is only a list where nothing may change', () => {
  show({ files: [saved('a')], links: [link('example.kz')], hasCover: true, readOnly: true })
  expect(screen.getAllByRole('button').map((button) => button.getAttribute('aria-label'))).toEqual([
    named(t.open, 'a.pdf'),
  ])
  expect(screen.queryByTestId('builder-file-input')).toBeNull()
  expect(screen.queryByTestId('builder-link-input')).toBeNull()
  expect(screen.getByRole('link').getAttribute('href')).toBe('https://example.kz/')
})

it('connects a mistake of the whole field with its button', () => {
  show({ error: ru.errors.file_or_link_required })
  const id = chooseButton().getAttribute('aria-describedby')!
  expect(textOf(document.getElementById(id))).toBe(ru.errors.file_or_link_required)
})
