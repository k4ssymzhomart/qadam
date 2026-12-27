import { act, fireEvent, screen, within } from '@testing-library/react'
import { NextIntlClientProvider } from 'next-intl'
import { useState, type ReactElement } from 'react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { ConfirmSheet } from '@/components/ui/confirm-sheet'
import { Dialog } from '@/components/ui/dialog'
import { EmptyState } from '@/components/ui/empty-state'
import { ErrorSummary } from '@/components/ui/error-summary'
import { HeroBlock } from '@/components/ui/hero-block'
import { Menu, type MenuItem } from '@/components/ui/menu'
import { Notice } from '@/components/ui/notice'
import { Sheet } from '@/components/ui/sheet'
import { Skeleton } from '@/components/ui/skeleton'
import { StatusScreen } from '@/components/ui/status-screen'
import { ToastProvider, Toaster, useToast } from '@/components/ui/toast'
import ru from '../../../messages/ru.json'
import { renderWithIntl } from '../render'

/** jsdom evaluates media queries against a 1024 px window; pin the answers per test. */
function mockMedia({ desktop = true, reducedMotion = false } = {}) {
  vi.spyOn(window, 'matchMedia').mockImplementation(
    (query: string) =>
      ({
        matches: query.includes('min-width')
          ? desktop
          : query.includes('no-preference')
            ? !reducedMotion
            : query.includes('reduce')
              ? reducedMotion
              : false,
        media: query,
        onchange: null,
        addListener: () => {},
        removeListener: () => {},
        addEventListener: () => {},
        removeEventListener: () => {},
        dispatchEvent: () => false,
      }) as MediaQueryList,
  )
}

const cancelEvent = () => new Event('cancel', { cancelable: true })

/** `rerender` keeps the tree shape of renderWithIntl, so state survives. */
const intl = (ui: ReactElement) => (
  <NextIntlClientProvider locale="ru" messages={ru} timeZone="Asia/Almaty">
    {ui}
  </NextIntlClientProvider>
)

afterEach(() => {
  vi.useRealTimers()
  vi.restoreAllMocks()
})

describe('Sheet and Dialog', () => {
  it('opens with showModal, is labelled by its title and asks to close on cancel (Esc)', () => {
    const showModal = vi.spyOn(HTMLDialogElement.prototype, 'showModal')
    const onClose = vi.fn()
    renderWithIntl(
      <Sheet
        open
        onClose={onClose}
        title="Отменить запись?"
        description="Место отдадим следующему."
        data-testid="sheet"
      />,
    )
    const dialog = screen.getByTestId('sheet') as HTMLDialogElement
    expect(showModal).toHaveBeenCalledTimes(1)
    expect(dialog.open).toBe(true)
    expect(dialog.dataset.presentation).toBe('sheet')
    expect(dialog.getAttribute('aria-labelledby')).toBe(screen.getByRole('heading', { name: 'Отменить запись?' }).id)
    expect(dialog.getAttribute('aria-describedby')).toBe(screen.getByText('Место отдадим следующему.').id)

    const cancel = cancelEvent()
    fireEvent(dialog, cancel)
    expect(cancel.defaultPrevented).toBe(true) // stays open until the parent says so
    expect(onClose).toHaveBeenCalledTimes(1)
    expect(dialog.open).toBe(true)
  })

  it('closes on a backdrop tap when dismissible and ignores Esc and the backdrop when not', () => {
    vi.useFakeTimers({ toFake: ['performance'] })
    const onClose = vi.fn()
    const { rerender } = renderWithIntl(<Dialog open onClose={onClose} title="Пригласить" data-testid="dialog" />)
    const dialog = screen.getByTestId('dialog')
    const beside = () => {
      fireEvent.pointerDown(dialog)
      fireEvent.click(dialog)
    }
    beside() // the second tap of a double tap on what has opened it
    expect(onClose).not.toHaveBeenCalled()
    vi.advanceTimersByTime(501)
    fireEvent.pointerDown(screen.getByRole('heading', { name: 'Пригласить' }))
    fireEvent.click(dialog) // a press that started inside does not count
    expect(onClose).not.toHaveBeenCalled()
    beside()
    expect(onClose).toHaveBeenCalledTimes(1)

    rerender(intl(<Dialog open onClose={onClose} title="Пригласить" dismissible={false} data-testid="dialog" />))
    fireEvent(dialog, cancelEvent())
    beside()
    expect(onClose).toHaveBeenCalledTimes(1)
  })

  it('closes after the 200 ms exit motion, then calls onAfterClose; at once under reduced motion', () => {
    vi.useFakeTimers()
    mockMedia({ reducedMotion: false })
    const onAfterClose = vi.fn()
    const close = vi.spyOn(HTMLDialogElement.prototype, 'close')
    const sheet = (open: boolean) => (
      <Sheet open={open} onClose={() => {}} onAfterClose={onAfterClose} title="Фильтры" data-testid="sheet" />
    )
    const { rerender } = renderWithIntl(sheet(true))
    const dialog = screen.getByTestId('sheet') as HTMLDialogElement
    rerender(intl(sheet(false)))
    expect(dialog.hasAttribute('data-closing')).toBe(true)
    expect(close).not.toHaveBeenCalled()
    act(() => vi.advanceTimersByTime(200))
    expect(close).toHaveBeenCalledTimes(1)
    expect(dialog.open).toBe(false)
    expect(dialog.hasAttribute('data-closing')).toBe(false)
    expect(onAfterClose).toHaveBeenCalledTimes(1)

    vi.mocked(window.matchMedia).mockRestore()
    mockMedia({ reducedMotion: true })
    rerender(intl(sheet(true)))
    expect(dialog.open).toBe(true)
    rerender(intl(sheet(false)))
    expect(dialog.open).toBe(false)
    expect(onAfterClose).toHaveBeenCalledTimes(2)
  })

  it('a sheet that closes together with the question opened from it calls onAfterClose once', () => {
    mockMedia({ reducedMotion: true })
    // A browser sends the `close` events a moment later: by then both dialogs are closed
    const closed: HTMLDialogElement[] = []
    vi.spyOn(HTMLDialogElement.prototype, 'close').mockImplementation(function (this: HTMLDialogElement) {
      this.removeAttribute('open')
      closed.push(this)
    })
    const after: string[] = []
    const sheets = (open: boolean) => (
      <Sheet open={open} onClose={() => {}} onAfterClose={() => after.push('sheet')} title="Финальные материалы">
        <Sheet open={open} onClose={() => {}} onAfterClose={() => after.push('question')} title="Отправить?" />
      </Sheet>
    )
    const { rerender } = renderWithIntl(sheets(true))
    rerender(intl(sheets(false)))
    expect(closed).toHaveLength(2)
    closed.forEach((dialog) => fireEvent(dialog, new Event('close')))
    expect(after).toEqual(['question', 'sheet'])
  })

  it('gives the focus back to the button that was clicked, also where the browser gave it none (Safari)', () => {
    mockMedia({ reducedMotion: true })
    /** Where the browser returns the focus to: whatever has it when the dialog opens */
    const before: (Element | null)[] = []
    vi.spyOn(HTMLDialogElement.prototype, 'showModal').mockImplementation(function (this: HTMLDialogElement) {
      before.push(document.activeElement)
      this.setAttribute('open', '')
    })
    function Page() {
      const [open, setOpen] = useState(false)
      return (
        <main tabIndex={-1}>
          <button onClick={() => setOpen(true)}>
            <span>Изменить</span>
          </button>
          <input aria-label="Поиск" />
          <Sheet open={open} onClose={() => setOpen(false)} title="Название" />
        </main>
      )
    }
    renderWithIntl(<Page />)
    const button = screen.getByRole('button', { name: 'Изменить' })
    const reopen = (focused: HTMLElement) => {
      act(() => void screen.getByRole('dialog').dispatchEvent(cancelEvent()))
      act(() => focused.focus())
      act(() => button.click())
    }
    // A click in jsdom moves no focus, like one in Safari: there it stays on the page or on the <main> around the button
    fireEvent.click(screen.getByText('Изменить'))
    reopen(screen.getByRole('main'))
    // Somebody who came to the button with the keyboard has the focus on it already
    reopen(button)
    expect(before).toEqual([button, button, button])

    // The focus stands elsewhere on purpose: it goes back there
    reopen(screen.getByRole('textbox'))
    expect(before[3]).toBe(screen.getByRole('textbox'))
  })

  it('focuses the first field, else the ink primary', () => {
    const footer = (
      <button type="button" data-variant="ink">
        Сохранить
      </button>
    )
    const { unmount } = renderWithIntl(
      <Sheet open onClose={() => {}} title="Название" size="tall" footer={footer}>
        <input aria-label="Название акции" />
      </Sheet>,
    )
    expect(document.activeElement).toBe(screen.getByRole('textbox', { name: 'Название акции' }))
    unmount()
    renderWithIntl(<Sheet open onClose={() => {}} title="Выйти?" footer={footer} />)
    expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Сохранить' }))
  })

  it('hidden texts belong to the part that scrolls, or the focus would scroll the header out of the sheet', () => {
    renderWithIntl(
      <>
        <Sheet open onClose={() => {}} title="Файлы" size="tall" data-testid="tall">
          <p className="sr-only">Загружено</p>
        </Sheet>
        <Sheet open onClose={() => {}} title="Вопрос" data-testid="auto">
          <p className="sr-only">Загружено</p>
        </Sheet>
      </>,
    )
    for (const id of ['tall', 'auto']) {
      const scrolling = screen.getByTestId(id).querySelectorAll('.overflow-y-auto')
      expect(scrolling.length).toBeGreaterThan(0)
      scrolling.forEach((part) => expect(part.classList.contains('relative')).toBe(true))
    }
  })

  it('tall sheets get a close button named by ui.close', () => {
    const onClose = vi.fn()
    renderWithIntl(<Sheet open onClose={onClose} title="Фильтры" size="tall" />)
    fireEvent.click(screen.getByRole('button', { name: ru.ui.close }))
    expect(onClose).toHaveBeenCalledTimes(1)
  })
})

describe('ConfirmSheet', () => {
  it('shows loading on the ink primary while onConfirm is pending', async () => {
    let finish = () => {}
    const onConfirm = vi.fn(
      () =>
        new Promise<void>((resolve) => {
          finish = resolve
        }),
    )
    renderWithIntl(
      <ConfirmSheet
        open
        onClose={() => {}}
        art="trash"
        title="Удалить работу?"
        body="Это нельзя отменить."
        confirmLabel="Удалить работу"
        onConfirm={onConfirm}
      />,
    )
    const confirm = screen.getByTestId('confirm-sheet-confirm')
    const cancel = screen.getByTestId('confirm-sheet-cancel')
    expect(confirm.dataset.variant).toBe('ink')
    expect(cancel.textContent).toBe(ru.ui.cancel)
    expect(document.activeElement).toBe(confirm) // no field, so the primary takes focus

    fireEvent.click(confirm)
    expect(onConfirm).toHaveBeenCalledTimes(1)
    expect(confirm.getAttribute('aria-busy')).toBe('true')
    expect(within(confirm).getByText(ru.ui.loading)).toBeTruthy()
    expect(confirm.textContent).toContain('Удалить работу') // the label keeps the width
    expect((cancel as HTMLButtonElement).disabled).toBe(true)
    fireEvent.click(confirm) // repeat taps are ignored
    expect(onConfirm).toHaveBeenCalledTimes(1)

    await act(async () => finish())
    expect(confirm.getAttribute('aria-busy')).toBeNull()
    expect((cancel as HTMLButtonElement).disabled).toBe(false)
  })

  it('the ghost runs onCancel when given, otherwise onClose', () => {
    const onClose = vi.fn()
    const onCancel = vi.fn()
    const props = {
      open: true,
      art: 'trash',
      title: 'Сохранить черновик?',
      body: 'Иначе изменения пропадут.',
      confirmLabel: 'Сохранить и выйти',
      onConfirm: () => {},
      onClose,
    } as const
    const { rerender } = renderWithIntl(
      <ConfirmSheet {...props} cancelLabel="Выйти без сохранения" onCancel={onCancel} />,
    )
    fireEvent.click(screen.getByRole('button', { name: 'Выйти без сохранения' }))
    expect(onCancel).toHaveBeenCalledTimes(1)
    expect(onClose).not.toHaveBeenCalled()
    rerender(intl(<ConfirmSheet {...props} />))
    fireEvent.click(screen.getByRole('button', { name: ru.ui.cancel }))
    expect(onClose).toHaveBeenCalledTimes(1)
  })

  it('guarded: neither the second half of a double tap nor a key that is held down answers', () => {
    vi.useFakeTimers()
    const onConfirm = vi.fn()
    const props = {
      art: 'alarm',
      title: 'Остановить кампанию?',
      body: 'Сканер перестанет принимать купоны.',
      confirmLabel: 'Остановить',
      onClose: () => {},
      onConfirm,
      guarded: true,
    } as const
    const { rerender } = renderWithIntl(<ConfirmSheet {...props} open />)
    const confirm = screen.getByTestId('confirm-sheet-confirm')
    const cancel = screen.getByTestId('confirm-sheet-cancel')
    const shut = () => [confirm, cancel].map((button) => button.classList.contains('pointer-events-none'))

    expect(shut()).toEqual([true, true])
    fireEvent.click(confirm) // a second Enter is a click as well
    expect(onConfirm).not.toHaveBeenCalled()

    act(() => vi.advanceTimersByTime(600))
    expect(shut()).toEqual([false, false])
    expect(fireEvent.keyDown(confirm, { key: 'Enter', repeat: true })).toBe(false) // no click follows
    expect(fireEvent.keyDown(confirm, { key: 'Enter' })).toBe(true)
    fireEvent.click(confirm)
    expect(onConfirm).toHaveBeenCalledTimes(1)

    rerender(intl(<ConfirmSheet {...props} open={false} />))
    rerender(intl(<ConfirmSheet {...props} open />))
    expect(shut()).toEqual([true, true]) // each time it is asked
  })
})

describe('Menu', () => {
  const makeItems = (): MenuItem[] => [
    { key: 'new', label: 'Новые', onSelect: vi.fn(), selected: false },
    { key: 'near', label: 'Ближайшие', onSelect: vi.fn(), selected: true },
    { key: 'free', label: 'Свободные места', onSelect: vi.fn(), selected: false },
  ]
  const renderMenu = (items: MenuItem[]) =>
    renderWithIntl(
      <Menu
        label="Сортировка"
        items={items}
        trigger={(props) => (
          <button type="button" {...props}>
            Открыть
          </button>
        )}
      />,
    )
  const press = (key: string) => fireEvent.keyDown(document.activeElement as Element, { key })

  it('from 768 px: a popover with arrow keys, Home/End, typeahead and Esc back to the trigger', () => {
    mockMedia({ desktop: true })
    renderMenu(makeItems())
    const trigger = screen.getByRole('button', { name: 'Открыть' })
    expect(trigger.getAttribute('aria-haspopup')).toBe('menu')
    expect(trigger.getAttribute('aria-expanded')).toBe('false')

    fireEvent.click(trigger)
    const menu = screen.getByRole('menu', { name: 'Сортировка' })
    const options = within(menu).getAllByRole('menuitemradio')
    expect(trigger.getAttribute('aria-expanded')).toBe('true')
    expect(trigger.getAttribute('aria-controls')).toBe(menu.id)
    expect(options[1]?.getAttribute('aria-checked')).toBe('true')
    expect(document.activeElement).toBe(options[1]) // the chosen item

    press('ArrowDown')
    expect(document.activeElement).toBe(options[2])
    press('ArrowDown')
    expect(document.activeElement).toBe(options[0]) // wraps
    press('End')
    expect(document.activeElement).toBe(options[2])
    press('Home')
    expect(document.activeElement).toBe(options[0])
    press('с')
    expect(document.activeElement).toBe(options[2])
    press('Escape')
    expect(screen.queryByRole('menu')).toBeNull()
    expect(document.activeElement).toBe(trigger)
  })

  it('from 768 px: choosing an item closes, returns focus and calls onSelect; ArrowUp opens on the last item', () => {
    mockMedia({ desktop: true })
    const items = makeItems()
    renderMenu(items)
    const trigger = screen.getByRole('button', { name: 'Открыть' })
    trigger.focus()
    press('ArrowUp')
    const options = within(screen.getByRole('menu')).getAllByRole('menuitemradio')
    expect(document.activeElement).toBe(options[2])
    fireEvent.click(screen.getByRole('menuitemradio', { name: 'Новые' }))
    expect(items[0]?.onSelect).toHaveBeenCalledTimes(1)
    expect(screen.queryByRole('menu')).toBeNull()
    expect(document.activeElement).toBe(trigger)
  })

  it('below 768 px: a sheet of rows; onSelect runs once the sheet has closed', () => {
    mockMedia({ desktop: false, reducedMotion: true })
    const items = makeItems()
    renderMenu(items)
    const trigger = screen.getByRole('button', { name: 'Открыть' })
    expect(trigger.getAttribute('aria-haspopup')).toBe('dialog')
    fireEvent.click(trigger)
    const sheet = screen.getByRole('dialog', { name: 'Сортировка' }) as HTMLDialogElement
    expect(sheet.open).toBe(true)
    const rows = within(sheet).getAllByRole('menuitemradio')
    expect(document.activeElement).toBe(rows[1]) // the chosen row
    fireEvent.click(rows[2] as HTMLElement)
    expect(sheet.open).toBe(false)
    expect(items[2]?.onSelect).toHaveBeenCalledTimes(1)
  })
})

function ToastButtons({ onUndo = () => {} }: { onUndo?: () => void }) {
  const { show } = useToast()
  return (
    <>
      <button type="button" onClick={() => show({ message: 'Ссылка скопирована' })}>
        neutral
      </button>
      <button type="button" onClick={() => show({ message: 'Сохранено', tone: 'success' })}>
        success
      </button>
      <button type="button" onClick={() => show({ message: 'Не получилось', tone: 'error' })}>
        error
      </button>
      <button
        type="button"
        onClick={() => show({ message: 'Запись отменена', action: { label: 'Вернуть', onClick: onUndo } })}
      >
        action
      </button>
    </>
  )
}

describe('Toast', () => {
  const renderToasts = (onUndo?: () => void) =>
    renderWithIntl(
      <ToastProvider>
        <ToastButtons onUndo={onUndo} />
        <Toaster />
      </ToastProvider>,
    )
  const tap = (name: string) => fireEvent.click(screen.getByRole('button', { name }))
  const messages = (region: HTMLElement) =>
    within(region)
      .queryAllByTestId('toast')
      .map((toast) => toast.textContent)

  it('announces neutral and success in role="status" and errors in role="alert", without taking focus', () => {
    renderToasts()
    const status = screen.getByRole('status')
    const alert = screen.getByRole('alert')
    expect(screen.queryAllByTestId('toast')).toHaveLength(0) // both regions exist before any toast

    tap('success')
    expect(messages(status)).toEqual(['Сохранено'])
    expect(within(status).getByTestId('toast').dataset.tone).toBe('success')
    tap('error')
    expect(messages(alert)).toEqual(['Не получилось'])
    expect(within(alert).getByRole('button', { name: ru.ui.close })).toBeTruthy()
    expect(screen.getByTestId('toaster').contains(document.activeElement)).toBe(false)
  })

  it('stays on the screen when the next page brings a shell of its own', () => {
    vi.useFakeTimers()
    const page = (shell: string) => (
      <ToastProvider>
        <div key={shell}>
          <ToastButtons />
          <Toaster />
        </div>
      </ToastProvider>
    )
    const { rerender } = renderWithIntl(page('form'))
    tap('success')
    rerender(intl(page('detail')))
    expect(messages(screen.getByRole('status'))).toEqual(['Сохранено'])
    act(() => vi.advanceTimersByTime(4000))
    expect(screen.queryAllByTestId('toast')).toHaveLength(0)
  })

  it('stacks at most two, newest on top', () => {
    renderToasts()
    const status = screen.getByRole('status')
    tap('neutral')
    tap('success')
    expect(messages(status)).toEqual(['Сохранено', 'Ссылка скопирована'])
    tap('action')
    expect(screen.getAllByTestId('toast')).toHaveLength(2)
    expect(messages(status)).toEqual(['Запись отмененаВернуть', 'Сохранено'])
    tap('error')
    expect(screen.getAllByTestId('toast')).toHaveLength(2)
    expect(messages(screen.getByRole('alert'))).toEqual(['Не получилось'])
    expect(messages(status)).toEqual(['Запись отмененаВернуть'])
  })

  it('lasts 4 s, 6 s with an action, 8 s for errors; the close button and the action dismiss it', () => {
    vi.useFakeTimers()
    const onUndo = vi.fn()
    renderToasts(onUndo)
    const count = () => screen.queryAllByTestId('toast').length
    const advance = (ms: number) => act(() => vi.advanceTimersByTime(ms))

    tap('success')
    advance(3999)
    expect(count()).toBe(1)
    advance(1)
    expect(count()).toBe(0)

    tap('action')
    advance(5999)
    expect(count()).toBe(1)
    advance(1)
    expect(count()).toBe(0)

    tap('error')
    advance(7999)
    expect(count()).toBe(1)
    advance(1)
    expect(count()).toBe(0)

    tap('error')
    fireEvent.click(screen.getByRole('button', { name: ru.ui.close }))
    expect(count()).toBe(0)

    tap('action')
    fireEvent.click(screen.getByRole('button', { name: 'Вернуть' }))
    expect(onUndo).toHaveBeenCalledTimes(1)
    expect(count()).toBe(0)
  })
})

describe('Notice', () => {
  it('is a status by default and an alert after a submit', () => {
    const { unmount } = renderWithIntl(<Notice title="Нужна доработка">Добавь источники.</Notice>)
    expect(screen.getByRole('status').textContent).toBe('Нужна доработкаДобавь источники.')
    unmount()
    renderWithIntl(
      <Notice tone="danger" live="alert">
        Не получилось загрузить.
      </Notice>,
    )
    expect(screen.getByRole('alert').dataset.tone).toBe('danger')
  })
})

describe('Skeleton', () => {
  it('keeps its place from the start and shows after 300 ms: busy blocks with a hidden loading label', () => {
    // CSS waits, so it also shows in the placeholder of a page that is still arriving, where React runs no effects
    const { container } = renderWithIntl(<Skeleton variant="row" />)
    const skeleton = within(container).getByTestId('skeleton')
    expect(skeleton.className).toContain('animate-fade-in')
    expect(skeleton.className).toContain('[animation-delay:300ms]')
    expect(skeleton.getAttribute('aria-busy')).toBe('true')
    expect(within(skeleton).getByText(ru.ui.loading)).toBeTruthy()
    expect(skeleton.querySelectorAll('[aria-hidden="true"]')).toHaveLength(3)
  })
})

describe('EmptyState', () => {
  it('checks its art on violet: unsafe art throws in development, moderate art passes from 64 px', () => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    expect(() => renderWithIntl(<EmptyState art="badge" title="Пока нет работ." />)).toThrow(/not allowed on violet/)
    expect(() => renderWithIntl(<EmptyState size="section" art="heart" title="Ничего не нашли." />)).toThrow(
      /not allowed on violet/,
    )
    expect(() => renderWithIntl(<EmptyState size="section" art="bell" title="Пока тихо." />)).not.toThrow()
  })

  it('screen: a violet tile with the art at 96, the title and an ink lg action', () => {
    renderWithIntl(
      <EmptyState
        art="megaphone"
        title="Пока нет акций."
        body="Учителя скоро добавят новые."
        action={{ children: 'Предложить акцию', onClick: () => {} }}
        data-testid="empty"
      />,
    )
    const art = screen.getByTestId('empty').querySelector('img')
    expect(art?.closest('[data-surface="violet"]')).not.toBeNull()
    expect(art?.getAttribute('width')).toBe('96')
    expect(screen.getByRole('heading', { level: 2 }).textContent).toBe('Пока нет акций.')
    expect(screen.getByRole('button', { name: 'Предложить акцию' }).dataset.variant).toBe('ink')
  })
})

describe('StatusScreen', () => {
  it('notFound: the fixed copy as the h1 and decorative compass art', () => {
    renderWithIntl(<StatusScreen kind="notFound" action={{ children: ru.common.home, onClick: () => {} }} />)
    const root = screen.getByTestId('status-screen')
    expect(root.dataset.kind).toBe('notFound')
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe(ru.errors.notFound)
    expect(screen.getByText(ru.errors.notFoundBody)).toBeTruthy()
    const art = root.querySelector('img')
    expect(art?.getAttribute('alt')).toBe('')
    expect(art?.getAttribute('src')).toBe('/art/compass.webp')
    expect(screen.getByRole('button', { name: ru.common.home }).dataset.variant).toBe('ink')
  })

  it('noAccess shows the reason; offline defaults its action to soft', () => {
    const { unmount } = renderWithIntl(<StatusScreen kind="noAccess" reason="Ученик скрыл профиль для комиссий." />)
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe(ru.errors.noAccess)
    expect(screen.getByText('Ученик скрыл профиль для комиссий.')).toBeTruthy()
    expect(screen.getByTestId('status-screen').querySelector('img')?.getAttribute('src')).toBe('/art/lock.webp')
    unmount()
    renderWithIntl(<StatusScreen kind="offline" action={{ children: ru.common.retry, onClick: () => {} }} />)
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe(ru.errors.offline)
    expect(screen.getByRole('button', { name: ru.common.retry }).dataset.variant).toBe('soft')
  })
})

describe('ErrorSummary', () => {
  it('is an alert titled with the count and links to each field', () => {
    renderWithIntl(
      <ErrorSummary
        errors={[
          { fieldId: 'title', message: 'Введите название' },
          { fieldId: 'date', message: 'Выберите дату' },
        ]}
      />,
    )
    const alert = screen.getByRole('alert')
    expect(within(alert).getByText('Проверь поля: 2')).toBeTruthy()
    expect(within(alert).getByRole('link', { name: 'Введите название' }).getAttribute('href')).toBe('#title')
    expect(within(alert).getByRole('link', { name: 'Выберите дату' }).getAttribute('href')).toBe('#date')
  })
})

describe('HeroBlock', () => {
  it('is violet with eager art at 212; loading swaps the art for a circle; unsafe art throws', () => {
    const { unmount } = renderWithIntl(<HeroBlock art="rocket" size="hero" data-testid="hero" />)
    const hero = screen.getByTestId('hero')
    expect(hero.dataset.surface).toBe('violet')
    const art = hero.querySelector('img')
    expect(art?.getAttribute('width')).toBe('212')
    expect(art?.getAttribute('loading')).toBe('eager')
    unmount()
    renderWithIntl(<HeroBlock art="plan" size="compact" loading data-testid="hero" />)
    expect(screen.getByTestId('hero').querySelector('img')).toBeNull()
    expect(screen.getByTestId('hero-loading')).toBeTruthy()
    vi.spyOn(console, 'error').mockImplementation(() => {})
    expect(() => renderWithIntl(<HeroBlock art="crown" size="hero" />)).toThrow(/not allowed on violet/)
  })
})
