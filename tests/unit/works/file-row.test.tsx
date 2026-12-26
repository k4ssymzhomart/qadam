import { cleanup, fireEvent, screen, within } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { FileDrop } from '@/components/ui/file-drop'
import { FileRow } from '@/components/ui/file-row'
import { LinkRow } from '@/components/works/link-row'
import { parseWorkLink } from '@/features/works/links'
import ru from '../../../messages/ru.json'
import { textOf } from '../p3/text-of'
import { renderWithIntl } from '../render'

const t = ru.projects.files
const named = (text: string, name: string) => text.replace('{name}', name)
type Props = Parameters<typeof FileRow>[0]

describe('FileRow (docs/02 §5.5.16)', () => {
  const show = (props: Partial<Props> = {}) => {
    cleanup()
    renderWithIntl(
      <ul>
        <FileRow kind="pdf" name="Отчёт.pdf" meta="2,4 МБ" data-testid="row" data-id="1" {...props} />
      </ul>,
    )
    return screen.getByTestId('row')
  }
  const buttons = (row: HTMLElement) =>
    within(row)
      .queryAllByRole('button')
      .map((button) => button.getAttribute('aria-label') ?? textOf(button))

  it('waits: its size, «В очереди» and a way out', () => {
    const onRemove = vi.fn()
    const row = show({ state: 'queued', onRemove, onOpen: vi.fn() })
    expect(row.dataset).toMatchObject({ state: 'queued', id: '1' })
    expect(textOf(row)).toContain(`2,4 МБ · ${t.queued}`)
    expect(buttons(row)).toEqual([named(t.cancelUpload, 'Отчёт.pdf')])
    fireEvent.click(within(row).getByTestId('file-remove'))
    expect(onRemove).toHaveBeenCalledTimes(1)
  })

  it('uploads: a progress bar with the name of the file, also while nobody knows how far it is', () => {
    const row = show({ state: 'uploading', progress: 40, note: 'Большой файл' })
    const bar = within(row).getByRole('progressbar', { name: named(t.progress, 'Отчёт.pdf') })
    expect(bar.getAttribute('aria-valuenow')).toBe('40')
    expect(textOf(row)).toMatch(/40 %.*Большой файл/)

    const unknown = within(show({ state: 'uploading', progress: null })).getByRole('progressbar')
    expect(unknown.hasAttribute('aria-valuenow')).toBe(false)
  })

  it('has failed: why, another attempt and a way out', () => {
    const onRetry = vi.fn()
    const row = show({ state: 'error', onRetry, onRemove: vi.fn(), onOpen: vi.fn() })
    expect(textOf(row)).toContain(t.failed)
    expect(textOf(row)).not.toContain('2,4 МБ')
    expect(buttons(row)).toEqual([named(t.retryNamed, 'Отчёт.pdf'), named(t.removeNamed, 'Отчёт.pdf')])
    fireEvent.click(screen.getByText(ru.ui.retry))
    expect(onRetry).toHaveBeenCalledTimes(1)
    expect(textOf(show({ state: 'error', error: 'В работе уже 20 файлов.' }))).toContain('В работе уже 20 файлов.')
  })

  it('is done: the row opens the file or saves it, and a menu stands in place of the ×', () => {
    const onOpen = vi.fn()
    const row = show({ onOpen, tag: t.cover, menu: <button type="button">menu</button>, onRemove: vi.fn() })
    expect(buttons(row)).toEqual([named(t.open, 'Отчёт.pdf'), 'menu'])
    expect(textOf(within(row).getByTestId('file-tag'))).toBe(t.cover)
    fireEvent.click(screen.getByRole('button', { name: named(t.open, 'Отчёт.pdf') }))
    expect(onOpen).toHaveBeenCalledTimes(1)
    expect(buttons(show({ onOpen, download: true }))).toEqual([named(t.downloadNamed, 'Отчёт.pdf')])
  })

  it('is busy without a control that could be pressed twice', () => {
    const row = show({ onOpen: vi.fn(), busy: true })
    expect(row.getAttribute('aria-busy')).toBe('true')
  })

  it('keeps the end of a long name in sight and the whole name for a screen reader', () => {
    const name = 'Большой отчёт о качестве воды в реке Есиль (1).pdf'
    const row = show({ name })
    expect(textOf(row.querySelector('[aria-hidden] > .shrink-0'))).toBe('(1).pdf')
    expect(textOf(row.querySelector('.sr-only'))).toBe(name)
  })

  it('shows a photo as a small picture that needs no words', () => {
    const row = show({ kind: 'image', thumbUrl: 'blob:thumb' })
    expect(row.querySelector('img')).toMatchObject({ alt: '', src: 'blob:thumb' })
  })
})

describe('LinkRow', () => {
  it('opens in a new tab, tells the page nothing and shows where it goes', () => {
    const onRemove = vi.fn()
    renderWithIntl(
      <ul>
        <LinkRow link={parseWorkLink('https://www.youtube.com/watch?v=abc')!} onRemove={onRemove} />
      </ul>,
    )
    const link = screen.getByRole('link')
    expect(textOf(link)).toBe(`youtube.com ${ru.ui.newTab}`)
    expect(link.getAttribute('href')).toBe('https://www.youtube.com/watch?v=abc')
    expect(link.getAttribute('target')).toBe('_blank')
    expect(link.getAttribute('rel')!.split(' ').sort()).toEqual(['nofollow', 'noopener', 'noreferrer', 'ugc'])
    expect(textOf(screen.getByTestId('link-row'))).toContain('/watch?v=abc')
    fireEvent.click(screen.getByRole('button', { name: named(t.removeNamed, 'youtube.com') }))
    expect(onRemove).toHaveBeenCalledTimes(1)
  })

  it.each([
    ['https://example.kz', undefined],
    ['https://example.kz/%D0%BE%D1%82%D1%87%D1%91%D1%82', '/отчёт'],
    ['https://example.kz/a%E2%80%AEfdp.exe', '/afdp.exe'], // U+202E turns the rest around
    ['https://example.kz/%E0%A4%A', '/%E0%A4%A'],
  ])('writes the rest of %s so that it can be read', (url, path) => {
    renderWithIntl(<LinkRow link={{ url, label: 'example.kz', kind: 'other' }} />)
    expect(screen.getByTestId('link-row').querySelector('.text-muted .truncate')?.textContent).toBe(path)
  })
})

describe('FileDrop (docs/02 §5.5.15)', () => {
  const onFiles = vi.fn<(files: File[]) => void>()
  const file = new File(['x'], 'a.pdf', { type: 'application/pdf' })
  const drop = (props: Partial<Parameters<typeof FileDrop>[0]> = {}) => {
    onFiles.mockClear()
    renderWithIntl(<FileDrop accept=".pdf" maxSizeMb={20} onFiles={onFiles} testId="input" {...props} />)
    return screen.getByRole('button', { name: t.choose }).closest('.bg-lilac')!
  }
  const input = () => screen.getByTestId('input') as HTMLInputElement

  it('opens the picker of the browser and hands over what was picked', () => {
    drop({ id: 'files' })
    const click = vi.spyOn(input(), 'click')
    fireEvent.click(document.getElementById('files')!)
    expect(click).toHaveBeenCalledTimes(1)
    expect(input()).toMatchObject({ accept: '.pdf', multiple: true, hidden: true })
    fireEvent.change(input(), { target: { files: [file, file] } })
    expect(onFiles).toHaveBeenCalledWith([file, file])
  })

  it('takes files that are dropped on it, and nothing else', () => {
    const card = drop({ multiple: false })
    fireEvent.dragEnter(card, { dataTransfer: { types: ['text/plain'], files: [] } })
    expect(screen.queryByText(t.drop)).toBeNull()
    fireEvent.drop(card, { dataTransfer: { types: ['text/plain'], files: [] } })
    expect(onFiles).not.toHaveBeenCalled()

    fireEvent.dragEnter(card, { dataTransfer: { types: ['Files'], files: [] } })
    expect(card.getAttribute('data-over')).toBe('true')
    fireEvent.dragLeave(card, { relatedTarget: document.body })
    expect(screen.queryByText(t.drop)).toBeNull()
    expect(fireEvent.drop(card, { dataTransfer: { types: ['Files'], files: [file, file] } })).toBe(false)
    expect(onFiles).toHaveBeenCalledWith([file])
  })

  it('does not let the browser open a file that falls next to it', () => {
    drop()
    const over = (types: string[]) => fireEvent.dragOver(document.body, { dataTransfer: { types } })
    expect([over(['Files']), over(['text/plain'])]).toEqual([false, true])
  })

  it('reads out what it did not take', () => {
    drop({ refused: [{ key: '1', name: 'фильм.mov', text: 'Не подойдёт' }] })
    expect(textOf(screen.getByRole('alert'))).toBe('фильм.movНе подойдёт')
  })
})
