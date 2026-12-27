// The shared causes behind the P2 walkthrough findings: messages in sheets, focus after a refusal, pickers, rows, chips.
import { act, fireEvent, screen, waitFor, within } from '@testing-library/react'
import { useState } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { Chip } from '@/components/ui/chip'
import { ChipGroup } from '@/components/ui/chip-group'
import { CodeField } from '@/components/ui/code-field'
import { ConfirmSheet } from '@/components/ui/confirm-sheet'
import { FilterBar } from '@/components/ui/filter-bar'
import { FormSheet } from '@/components/ui/form-sheet'
import { ListRow } from '@/components/ui/list-row'
import { OptionRow } from '@/components/ui/option-row'
import { SelectField } from '@/components/ui/select-field'
import { Sheet } from '@/components/ui/sheet'
import { TextField } from '@/components/ui/text-field'
import { ToastProvider, Toaster, useToast } from '@/components/ui/toast'
import { FocusedStep } from '@/components/shell/focused-step'
import { LanguageSwitcher } from '@/components/shell/language-switcher'
import { searchWords } from '@/lib/search-words'
import type { ActionResult } from '@/lib/errors'
import { useAct } from '@/lib/use-act'
import ru from '../../../messages/ru.json'
import { inIntl, renderWithIntl } from '../render'

vi.mock('next/navigation', async (original) => ({
  ...(await original<typeof import('next/navigation')>()),
  useRouter: () => ({ back: () => {}, push: () => {} }),
}))

const refused: ActionResult = { ok: false, error: { key: 'errors.target_other_school' } }
const saved: ActionResult = { ok: true, data: undefined }

beforeEach(() => vi.stubGlobal('scrollTo', () => {}))
afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

describe('messages while a sheet is open', () => {
  function Page({ answers }: { answers: ActionResult[] }) {
    const [open, setOpen] = useState(false)
    const [pending, run] = useAct()
    const toast = useToast()
    return (
      <>
        <button onClick={() => toast.show({ message: 'раньше' })}>before</button>
        <button onClick={() => setOpen(true)}>open</button>
        <button onClick={() => toast.show({ message: 'скопировано' })}>status</button>
        <button onClick={() => toast.show({ message: 'не вышло', tone: 'error' })}>error</button>
        <FormSheet
          open={open}
          onClose={() => setOpen(false)}
          title="Статус"
          submitLabel="Сохранить"
          pending={pending}
          onSubmit={() => run(async () => answers.shift() ?? saved, { done: 'Сохранено', onOk: () => setOpen(false) })}
          data-testid="sheet"
        >
          <TextField label="Заметка" />
        </FormSheet>
        <Toaster />
      </>
    )
  }
  const mount = (answers: ActionResult[]) =>
    renderWithIntl(
      <ToastProvider>
        <Page answers={answers} />
      </ToastProvider>,
    )
  const submit = () => act(async () => void fireEvent.submit(screen.getByLabelText('Заметка').closest('form')!))

  it('a refusal is an alert inside the sheet, not a toast on the inert page', async () => {
    mount([refused])
    fireEvent.click(screen.getByText('open'))
    await submit()
    const sheet = screen.getByTestId('sheet')
    expect(within(sheet).getByRole('alert').textContent).toContain(ru.errors.target_other_school)
    expect(screen.queryByTestId('toast')).toBeNull()
  })
  it('the next attempt clears it, and success is said on the page after the sheet has closed', async () => {
    mount([refused, saved])
    fireEvent.click(screen.getByText('open'))
    await submit()
    await submit()
    expect(screen.queryByTestId('sheet-message')).toBeNull()
    expect(screen.getByTestId('toast').textContent).toContain('Сохранено')
  })
  it('an error does not follow the person out of the sheet', async () => {
    mount([refused])
    fireEvent.click(screen.getByText('open'))
    await submit()
    fireEvent.click(within(screen.getByTestId('sheet')).getByText(ru.ui.cancel))
    await waitFor(() => expect(screen.queryByTestId('sheet-message')).toBeNull())
    expect(screen.queryByTestId('toast')).toBeNull()
  })
  it('a status read in the sheet is not said again on the page', async () => {
    mount([])
    fireEvent.click(screen.getByText('open'))
    fireEvent.click(screen.getByText('status'))
    expect(screen.getByTestId('sheet-message').textContent).toContain('скопировано')
    fireEvent.click(within(screen.getByTestId('sheet')).getByText(ru.ui.cancel))
    await waitFor(() => expect(screen.queryByTestId('sheet-message')).toBeNull())
    expect(screen.queryByTestId('toast')).toBeNull()
  })
  it('a status that an error replaced does not come back when the sheet closes', async () => {
    mount([])
    fireEvent.click(screen.getByText('open'))
    act(() => {
      screen.getByText('status').click()
      screen.getByText('error').click()
    })
    expect(screen.getByTestId('sheet-message').textContent).toContain('не вышло')
    fireEvent.click(within(screen.getByTestId('sheet')).getByText(ru.ui.cancel))
    await waitFor(() => expect(screen.queryByTestId('sheet-message')).toBeNull())
    expect(screen.queryByTestId('toast')).toBeNull()
  })
  it('a toast from before the sheet opened stays where it was', () => {
    mount([])
    fireEvent.click(screen.getByText('before'))
    fireEvent.click(screen.getByText('open'))
    expect(screen.getByTestId('toast').textContent).toContain('раньше')
    expect(screen.queryByTestId('sheet-message')).toBeNull()
  })
})

describe('a form that is being saved', () => {
  it('cannot be closed, so a refusal always finds it', async () => {
    vi.useFakeTimers({ toFake: ['performance'] })
    let settle: (result: ActionResult) => void = () => {}
    function Page() {
      const [open, setOpen] = useState(true)
      const [pending, run] = useAct()
      const save = () => run(() => new Promise<ActionResult>((resolve) => (settle = resolve)))
      return (
        <FormSheet
          open={open}
          onClose={() => setOpen(false)}
          title="Пароль"
          submitLabel="Сохранить"
          pending={pending}
          onSubmit={save}
        >
          <TextField label="Пароль" />
        </FormSheet>
      )
    }
    renderWithIntl(<Page />)
    const sheet = screen.getByRole('dialog') as HTMLDialogElement
    await act(
      async () => void fireEvent.submit(screen.getByLabelText('Пароль', { selector: 'input' }).closest('form')!),
    )
    fireEvent(sheet, new Event('cancel', { cancelable: true })) // Esc
    vi.advanceTimersByTime(501) // from then on a press beside a sheet counts
    fireEvent.pointerDown(sheet)
    fireEvent.click(sheet) // the backdrop
    await act(async () => settle(refused))
    expect(sheet.open).toBe(true)
    expect(within(sheet).getByRole('alert').textContent).toContain(ru.errors.target_other_school)
    fireEvent(sheet, new Event('cancel', { cancelable: true }))
    await waitFor(() => expect(sheet.open).toBe(false))
  })
})

describe('the message about a lost connection', () => {
  it('leaves with the next attempt', async () => {
    let online = false
    vi.spyOn(navigator, 'onLine', 'get').mockImplementation(() => online)
    function Page() {
      const [, run] = useAct()
      return <button onClick={() => void run(async () => saved, { done: 'Сохранено' })}>save</button>
    }
    renderWithIntl(
      <ToastProvider>
        <Page />
        <Toaster />
      </ToastProvider>,
    )
    await act(async () => void fireEvent.click(screen.getByText('save')))
    expect(screen.getByTestId('toast').textContent).toContain(ru.ui.offlineAction)
    online = true
    act(() => void window.dispatchEvent(new Event('online')))
    await act(async () => void fireEvent.click(screen.getByText('save')))
    expect(screen.getByTestId('toast').textContent).toContain('Сохранено')
    vi.restoreAllMocks()
  })
  it('stands there once, whichever buttons asked', async () => {
    vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(false)
    function Button({ name }: { name: string }) {
      const [, run] = useAct()
      return <button onClick={() => void run(async () => saved)}>{name}</button>
    }
    renderWithIntl(
      <ToastProvider>
        <Button name="one" />
        <Button name="two" />
        <LanguageSwitcher variant="inline" />
        <Toaster />
      </ToastProvider>,
    )
    await act(async () => void fireEvent.click(screen.getByText('one')))
    await act(async () => void fireEvent.click(screen.getByText('two')))
    await act(async () => void fireEvent.click(screen.getByTestId('lang-option-kk')))
    expect(screen.getAllByText(ru.ui.offlineAction)).toHaveLength(1)
    vi.restoreAllMocks()
  })
  it('takes no message of the next page with it', async () => {
    const online = vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(false)
    function Page({ name }: { name: string }) {
      const [, run] = useAct()
      const toast = useToast()
      return (
        <button onClick={() => void run(async () => (toast.show({ message: `${name} готово` }), saved))}>{name}</button>
      )
    }
    const page = (name: string) => (
      <ToastProvider key={name}>
        <Page name={name} />
        <Page name={`${name}2`} />
        <Toaster />
      </ToastProvider>
    )
    const { rerender } = renderWithIntl(page('one'))
    await act(async () => void fireEvent.click(screen.getByText('one')))
    online.mockReturnValue(true)
    rerender(inIntl(page('two'))) // a shell of its own, with a toast list of its own
    await act(async () => void fireEvent.click(screen.getByText('two')))
    await act(async () => void fireEvent.click(screen.getByText('two2')))
    expect(screen.getByText('two готово')).toBeTruthy()
    expect(screen.getByText('two2 готово')).toBeTruthy()
    vi.restoreAllMocks()
  })
})

describe('a toast under a finger', () => {
  it.each([
    ['touch', null],
    ['mouse', 'Сохранено'],
  ])('%s', (pointerType, left) => {
    vi.useFakeTimers()
    function Page() {
      const toast = useToast()
      return <button onClick={() => toast.show({ message: 'Сохранено' })}>save</button>
    }
    renderWithIntl(
      <ToastProvider>
        <Page />
        <Toaster />
      </ToastProvider>,
    )
    fireEvent.click(screen.getByText('save'))
    // jsdom has no PointerEvent: React reads pointerenter from pointerover
    const over = new MouseEvent('pointerover', { bubbles: true })
    Object.defineProperty(over, 'pointerType', { value: pointerType })
    act(() => void screen.getByTestId('toast').dispatchEvent(over))
    act(() => void vi.advanceTimersByTime(5000))
    expect(screen.queryByTestId('toast')?.textContent ?? null).toBe(left)
  })
})

describe('focus after a refused submit', () => {
  function Step() {
    const [error, setError] = useState<string>()
    const [value, setValue] = useState('')
    return (
      <FocusedStep
        step="1"
        art="nametag"
        flow="Регистрация"
        title="Имя"
        onSubmit={() => setError('Заполните поле')}
        primary={<button type="submit">Далее</button>}
      >
        <TextField label="Имя" defaultValue="Аружан" />
        <TextField label="Фамилия" value={value} onChange={(e) => setValue(e.target.value)} error={error} />
      </FocusedStep>
    )
  }
  it('goes to the first invalid field, and never back while the person types elsewhere', async () => {
    renderWithIntl(<Step />)
    const next = screen.getByText('Далее')
    next.focus()
    await act(async () => void fireEvent.submit(next.closest('form')!))
    expect(document.activeElement).toBe(screen.getByLabelText('Фамилия'))
    const first = screen.getByLabelText('Имя')
    first.focus()
    fireEvent.input(first, { target: { value: 'Ару' } })
    expect(document.activeElement).toBe(first)
  })
})

describe('focus when the server judges the form', () => {
  function Form({ answers }: { answers: string[] }) {
    const [field, setField] = useState<string>()
    const [, run] = useAct()
    const submit = () => run(async () => ({ ok: true, data: undefined }), { onOk: () => setField(answers.shift()) })
    return (
      <FormSheet open onClose={() => {}} title="Школа" submitLabel="Сохранить" onSubmit={submit}>
        <TextField label="Название" error={field === 'name' ? 'Заполните поле' : undefined} />
        <TextField label="Адрес" error={field === 'slug' ? 'Уже занят' : undefined} />
      </FormSheet>
    )
  }
  it('follows the newest answer, not the error of the attempt before', async () => {
    renderWithIntl(<Form answers={['name', 'slug']} />)
    const submit = () => act(async () => void fireEvent.submit(screen.getByLabelText('Название').closest('form')!))
    await submit()
    expect(document.activeElement).toBe(screen.getByLabelText('Название'))
    await submit()
    expect(document.activeElement).toBe(screen.getByLabelText('Адрес'))
  })
})

describe('the same mistake twice', () => {
  function Login() {
    const [error, setError] = useState<string>()
    return (
      <FormSheet open onClose={() => {}} title="Вход" submitLabel="Дальше" onSubmit={() => setError('Заполните поле')}>
        <TextField label="Почта" error={error} />
      </FormSheet>
    )
  }
  it('brings the focus back each time, although nothing on the page changes', async () => {
    renderWithIntl(<Login />)
    const field = screen.getByLabelText('Почта')
    for (let attempt = 0; attempt < 2; attempt++) {
      screen.getByText('Дальше').focus()
      await act(async () => void fireEvent.submit(field.closest('form')!))
      await waitFor(() => expect(document.activeElement).toBe(field))
    }
  })
})

describe('the row that a decision removes', () => {
  function Row({ onDone }: { onDone: () => void }) {
    const [, run] = useAct()
    return <button onClick={() => void run(async () => saved, { onOk: onDone })}>Подтвердить</button>
  }
  function List() {
    const [there, setThere] = useState(true)
    return (
      <main>
        <h1>Школа</h1>
        <section>
          <h2>Просят подтвердить</h2>
          {there && <Row onDone={() => setThere(false)} />}
        </section>
      </main>
    )
  }
  it('leaves the focus on the heading of its section', async () => {
    renderWithIntl(<List />)
    const button = screen.getByText('Подтвердить')
    button.focus()
    await act(async () => void fireEvent.click(button))
    await waitFor(() => expect(document.activeElement).toBe(screen.getByText('Просят подтвердить')))
  })
  it('skips the title of a closed sheet: the language menu stands before the h1 on phones', async () => {
    function Page() {
      const [there, setThere] = useState(true)
      return (
        <main>
          <dialog>
            <h2>Язык</h2>
          </dialog>
          <h1>Школа</h1>
          {there && <Row onDone={() => setThere(false)} />}
        </main>
      )
    }
    renderWithIntl(<Page />)
    const button = screen.getByText('Подтвердить')
    button.focus()
    await act(async () => void fireEvent.click(button))
    await waitFor(() => expect(document.activeElement).toBe(screen.getByText('Школа')))
  })
})

describe('SelectField', () => {
  const options = [
    ...Array.from({ length: 9 }, (_, i) => ({ value: `s${i}`, label: `Ученик ${i}` })),
    { value: 'aru', label: 'Сатыбалдина Аружан' },
  ]
  function Field() {
    const [value, setValue] = useState('')
    return <SelectField label="Кому" options={options} value={value} onChange={setValue} data-testid="field" />
  }
  const open = async () => {
    renderWithIntl(<Field />)
    await act(async () => fireEvent.click(screen.getByTestId('field')))
    return screen.getByRole('dialog') as HTMLDialogElement
  }
  const search = (list: HTMLElement, value: string) =>
    fireEvent.change(within(list).getByRole('searchbox'), { target: { value } })

  it('finds «Имя Фамилия» although names are stored surname first, and says when nothing matches', async () => {
    const list = await open()
    search(list, 'аружан сат')
    expect(within(list).getAllByRole('radio')).toHaveLength(1)
    search(list, 'Болат')
    expect(within(list).queryAllByRole('radio')).toHaveLength(0)
    expect(within(list).getByText(ru.ui.nothingFound)).toBeTruthy()
  })
  it('an arrow key moves the choice without closing the list; Enter confirms', async () => {
    const list = await open()
    const radio = within(list).getAllByRole('radio')[1]!
    fireEvent.keyDown(radio, { key: 'ArrowDown' })
    fireEvent.click(radio) // what the browser fires for the radio the arrow moved to
    fireEvent.keyUp(radio, { key: 'ArrowDown' })
    expect(list.open).toBe(true)
    expect((radio as HTMLInputElement).checked).toBe(true)
    fireEvent.keyDown(radio, { key: 'Enter' })
    await waitFor(() => expect(list.open).toBe(false))
    expect(screen.getByTestId('field').textContent).toContain('Ученик 1')
    expect(document.activeElement).toBe(screen.getByTestId('field'))
  })
  it('Esc leaves the field as it was, whatever the arrow keys reached', async () => {
    const list = await open()
    const radios = () => within(list).getAllByRole<HTMLInputElement>('radio')
    fireEvent.click(radios()[2]!)
    await waitFor(() => expect(list.open).toBe(false))
    await act(async () => fireEvent.click(screen.getByTestId('field')))
    fireEvent.keyDown(radios()[5]!, { key: 'ArrowDown' })
    fireEvent.click(radios()[5]!)
    fireEvent.keyUp(radios()[5]!, { key: 'ArrowDown' })
    fireEvent(list, new Event('cancel', { cancelable: true }))
    await waitFor(() => expect(list.open).toBe(false))
    expect(screen.getByTestId('field').textContent).toContain('Ученик 2')
    await act(async () => fireEvent.click(screen.getByTestId('field')))
    expect(radios()[2]!.checked).toBe(true)
  })
  it('a tap on the option that is already chosen closes the list too', async () => {
    const list = await open()
    fireEvent.click(within(list).getAllByRole('radio')[2]!)
    await waitFor(() => expect(list.open).toBe(false))
    await act(async () => fireEvent.click(screen.getByTestId('field')))
    fireEvent.click(within(list).getAllByRole('radio')[2]!)
    await waitFor(() => expect(list.open).toBe(false))
  })
})

describe('a second tap while the sheet slides out', () => {
  // With the exit motion on, as for most people
  beforeEach(() =>
    vi.stubGlobal('matchMedia', () => ({ matches: true, addEventListener() {}, removeEventListener() {} })),
  )
  it('does not choose another option', async () => {
    const choose = vi.fn()
    const options = ['a', 'b', 'c'].map((value) => ({ value, label: value }))
    renderWithIntl(<SelectField label="Кому" options={options} onChange={choose} data-testid="field" />)
    await act(async () => fireEvent.click(screen.getByTestId('field')))
    const radios = screen.getAllByRole('radio')
    fireEvent.click(radios[0]!)
    fireEvent.click(radios[2]!)
    expect(choose.mock.calls).toEqual([['a']])
    expect((radios[2] as HTMLInputElement).checked).toBe(false)
  })
  it('does not confirm twice', async () => {
    const confirmed = vi.fn()
    function Page() {
      const [open, setOpen] = useState(true)
      const onConfirm = async () => {
        confirmed()
        setOpen(false)
      }
      return (
        <ConfirmSheet
          open={open}
          onClose={() => setOpen(false)}
          art="lock"
          title="Удалить?"
          body="Насовсем"
          confirmLabel="Удалить"
          onConfirm={onConfirm}
        />
      )
    }
    renderWithIntl(<Page />)
    const yes = screen.getByTestId('confirm-sheet-confirm')
    await act(async () => void fireEvent.click(yes))
    await act(async () => void fireEvent.click(yes))
    expect(confirmed).toHaveBeenCalledTimes(1)
  })
})

describe('initial focus of a sheet', () => {
  it('is the select above the radios', () => {
    renderWithIntl(
      <Sheet open onClose={() => {}} title="Статус">
        <SelectField label="Ученик" options={[]} onChange={() => {}} data-testid="student" />
        <OptionRow type="radio" name="scope" label="Школа" />
      </Sheet>,
    )
    expect(document.activeElement).toBe(screen.getByTestId('student'))
  })
  it('is the chosen radio, not the first one', () => {
    renderWithIntl(
      <Sheet open onClose={() => {}} title="Класс">
        <fieldset>
          <OptionRow type="radio" name="grade" label="5" />
          <OptionRow type="radio" name="grade" label="10" defaultChecked />
        </fieldset>
      </Sheet>,
    )
    expect(document.activeElement).toBe(screen.getByLabelText('10'))
  })
  it('is the text itself in a sheet that is only read, so the arrow keys scroll it', () => {
    renderWithIntl(
      <Sheet open onClose={() => {}} title="Условия" size="tall" reading>
        <p>Текст</p>
      </Sheet>,
    )
    const region = screen.getByRole('region', { name: 'Условия' })
    expect(region.tabIndex).toBe(0)
    expect(document.activeElement).toBe(region)
  })
})

describe('chips', () => {
  it('name what a tap removes, and only toggles are announced as pressed or not', () => {
    renderWithIntl(
      <>
        <Chip removable removeLabel="Убрать «фотошоп»" label="фотошоп" />
        <Chip label="Добавить" />
        <Chip label="Физика" selected={false} />
      </>,
    )
    expect(screen.getByRole('button', { name: 'Убрать «фотошоп»' })).toBeTruthy()
    expect(screen.getByText('Добавить').closest('button')!.hasAttribute('aria-pressed')).toBe(false)
    expect(screen.getByText('Физика').closest('button')!.getAttribute('aria-pressed')).toBe('false')
  })
  it('a scrolling row brings the chosen chip to its own snap point', () => {
    vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(function (this: HTMLElement) {
      const [left, right] = this.getAttribute('aria-current') ? [313, 457] : [0, 390]
      return { left, right } as DOMRect
    })
    renderWithIntl(
      <ChipGroup selection="none" layout="scroll" legend="Разделы" data-testid="row">
        <Chip as="link" href="/a" label="Учителя" />
        <Chip as="link" href="/b" label="Үйлестірушілер" selected />
      </ChipGroup>,
    )
    expect(screen.getByTestId('row').firstElementChild!.scrollLeft).toBe(313)
    vi.restoreAllMocks()
  })
  it('of the filters it does not: «Фильтры · 1», the first chip, has to stay in sight', () => {
    vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(function (this: HTMLElement) {
      const [left, right] = this.getAttribute('aria-pressed') === 'true' ? [313, 457] : [0, 390]
      return { left, right } as DOMRect
    })
    const soon = { key: 'soon', label: 'Скоро', selected: true, onToggle: () => {} }
    renderWithIntl(
      <FilterBar legend="Фильтры" onOpenFilters={() => {}} activeCount={1} toggles={[soon]} data-testid="bar" />,
    )
    expect(screen.getByRole('button', { name: 'Скоро' }).getAttribute('aria-pressed')).toBe('true')
    expect(screen.getByTestId('bar').querySelector('fieldset > div, [role=group] > div')!.scrollLeft).toBe(0)
    vi.restoreAllMocks()
  })
})

describe('CodeField for an invite', () => {
  function Code() {
    const [value, setValue] = useState('')
    return <CodeField mask="invite" label="Код" value={value} onValueChange={setValue} />
  }
  const typed = (value: string) => {
    fireEvent.change(screen.getByLabelText('Код'), { target: { value } })
    return (screen.getByLabelText('Код') as HTMLInputElement).value
  }
  it('takes the prefix from a Russian or Kazakh keyboard', () => {
    renderWithIntl(<Code />)
    expect((screen.getByLabelText('Код') as HTMLInputElement).placeholder).toBe('KOM-XXXX-XXXX')
    expect(typed('ком-demo-7k2p')).toBe('KOM-DEMO-7K2P')
    expect(typed('ко')).toBe('KO')
    expect(typed('KOM-DEMO-0001')).toBe('KOM-DEMO-0001')
  })
})

describe('ListRow', () => {
  it('keeps the chevron outside the part that wraps', () => {
    renderWithIntl(<ListRow label="Құпиясөз" value="Орнатылмаған" onClick={() => {}} data-testid="row" />)
    const chevron = screen.getByTestId('row').querySelector('svg')!
    expect(chevron.closest('.flex-wrap')).toBeNull()
    expect(screen.getByText('Орнатылмаған').closest('.flex-wrap')).toBeTruthy()
  })
})

describe('searchWords', () => {
  it('splits a name in any spelling', () => {
    expect(searchWords(' Аружан  С. ')).toEqual(['Аружан', 'С'])
    expect(searchWords('  ')).toEqual([])
  })
})
