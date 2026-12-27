import { act, fireEvent, screen, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { ToastProvider, Toaster } from '@/components/ui/toast'
import { useReviewDraft } from '@/components/works/review-draft'
import type { ReviewMode } from '@/components/works/review-fields'
import { ReviewPanel } from '@/components/works/review-panel'
import type { ReviewValues } from '@/features/reviews/schemas'
import type { ReviewDecision, ReviewSaved } from '@/features/reviews/types'
import type { ActionResult, AppError } from '@/lib/errors'
import { useSheet } from '@/lib/use-sheet'
import ru from '../../../messages/ru.json'
import { renderWithIntl } from '../render'

// docs/02 §5.7.16 [F3.4, F4.1], P5-S4 to S6: the same form in a sheet on a phone and in a pane on a desktop.
const t = ru.teacher.review
const TODAY = '2026-12-27'
const SAVED: ReviewSaved = { status: 'reviewed', certificates: 0, nextWorkId: null }

const save = vi.fn<(values: ReviewValues) => Promise<ActionResult<ReviewSaved>>>()
const onSaved = vi.fn()
const onRefused = vi.fn<(error: AppError) => boolean | void>()
const refused = (error: AppError) => save.mockResolvedValueOnce({ ok: false, error })

/** The window: a phone, or a desktop, where the pane may exist. No motion, so a closed sheet is gone at once */
function mockMedia(desktop: boolean) {
  vi.spyOn(window, 'matchMedia').mockImplementation(
    (query: string) =>
      ({
        matches: query.includes('min-width') ? desktop : !query.includes('no-preference'),
        media: query,
        addEventListener: () => {},
        removeEventListener: () => {},
      }) as unknown as MediaQueryList,
  )
}

type ScreenProps = { place: 'sheet' | 'pane'; mode?: ReviewMode; first?: ReviewDecision }
/** As a page uses it: the draft lives in the screen, two buttons open the sheet with their decision. */
function Screen({ place, mode = 'decide', first }: ScreenProps) {
  const draft = useReviewDraft(first)
  const sheet = useSheet<ReviewMode>()
  const open = (decision: ReviewDecision) => () => {
    draft.change('decision', decision)
    sheet.show(mode)
  }
  const panel = { draft, action: save, onSaved, onRefused }
  return (
    <>
      <button onClick={open('reviewed')}>Принять</button>
      <button onClick={open('needs_revision')}>Вернуть</button>
      <output data-testid="draft">{JSON.stringify(draft.value)}</output>
      {place === 'pane' && <ReviewPanel mode={mode} {...panel} />}
      {sheet.value && <ReviewPanel mode={sheet.value} {...panel} sheet={sheet.sheet} />}
    </>
  )
}
const show = (props: ScreenProps) => {
  mockMedia(props.place === 'pane')
  return renderWithIntl(
    <ToastProvider>
      <Screen {...props} />
      <Toaster />
    </ToastProvider>,
  )
}
const press = (element: HTMLElement) => act(async () => void fireEvent.click(element))
const at = (id: string) => screen.getByTestId(id)
const none = (id: string) => expect(screen.queryByTestId(id)).toBeNull()
const submit = () => press(at('review-submit'))
const comment = () => at('review-comment') as HTMLTextAreaElement
const type = (text: string) => act(async () => void fireEvent.change(comment(), { target: { value: text } }))
const setDate = (day: string) =>
  act(async () => void fireEvent.change(at('review-defence-date'), { target: { value: day } }))
const draft = () => JSON.parse(at('draft').textContent!) as ReviewValues
/** What stands under a field, as a screen reader finds it */
const saysAbout = (field: HTMLElement) =>
  (field.getAttribute('aria-describedby') ?? '')
    .split(' ')
    .map((id) => document.getElementById(id)?.textContent ?? '')
    .join(' ')
/** The panel in the sheet, opened by the button «Принять» or «Вернуть» */
const opened = async (button = 'Принять', mode?: ReviewMode) => {
  show({ place: 'sheet', mode })
  await press(screen.getByText(button))
  return at('review-panel')
}

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'], now: new Date(`${TODAY}T10:00:00+05:00`) })
  save.mockReset().mockResolvedValue({ ok: true, data: SAVED })
  onSaved.mockReset()
  onRefused.mockReset()
})
afterEach(() => {
  vi.useRealTimers()
  vi.restoreAllMocks()
})

describe('ReviewPanel: what it asks', () => {
  it('starts with the decision of the button, and the one ink button says it', async () => {
    await opened('Вернуть')
    expect((at('review-decision-needs_revision') as HTMLInputElement).checked).toBe(true)
    expect(at('review-submit').textContent).toBe(t.return)
    await press(at('review-decision-reviewed'))
    expect(at('review-submit').textContent).toBe(t.accept)
    expect(at('review-panel').querySelectorAll('button[type=submit], [form]')).toHaveLength(1)
  })

  it('the marks are one named radio group from 1 to 5, and only for «Проверено»', async () => {
    await opened()
    const group = screen.getByRole('radiogroup', { name: t.mark })
    const marks = within(group).getAllByRole<HTMLInputElement>('radio')
    expect(marks.map((mark) => mark.value)).toEqual(['1', '2', '3', '4', '5'])
    expect(new Set(marks.map((mark) => mark.name)).size).toBe(1)
    expect(marks.map((mark) => mark.getAttribute('aria-label'))).toEqual(
      [1, 2, 3, 4, 5].map((n) => ru.projects.mark.replace('{mark}', String(n))),
    )
    await press(at('review-mark-4'))
    expect(marks.map((mark) => mark.checked)).toEqual([false, false, false, true, false])

    await press(at('review-decision-needs_revision'))
    none('review-mark-4')
    none('review-defence-toggle')
    await press(at('review-decision-reviewed'))
    expect((at('review-mark-4') as HTMLInputElement).checked).toBe(true)
  })

  it('the date comes with the switch: today, and no later day in the picker', async () => {
    await opened()
    none('review-defence-date')
    await press(at('review-defence-toggle'))
    const date = at('review-defence-date') as HTMLInputElement
    expect([date.type, date.value, date.max]).toEqual(['date', TODAY, TODAY])
    expect(saysAbout(date)).toContain(t.defenceHelper)
  })

  it('the date does not hide under the button: it comes into sight with the switch', async () => {
    const seen: (string | null)[] = []
    Element.prototype.scrollIntoView = function (this: Element, how) {
      expect(how).toEqual({ block: 'nearest' }) // no further than it has to
      seen.push(this.querySelector('input')?.getAttribute('data-testid') ?? null)
    }
    await opened()
    await press(at('review-defence-toggle'))
    expect(seen).toEqual(['review-defence-date'])
    await press(at('review-defence-toggle'))
    none('review-defence-date')
    expect(seen).toHaveLength(1)
    Reflect.deleteProperty(Element.prototype, 'scrollIntoView')
  })

  it('«Вернуть на доработку» asks only for the comment', async () => {
    await opened('Вернуть', 'reopen')
    none('review-decision-reviewed')
    none('review-mark-1')
    none('review-defence-toggle')
    expect(at('review-submit').textContent).toBe(t.reopen)
    await type('Убери фамилии')
    await submit()
    expect(save.mock.calls[0]![0]).toMatchObject({
      expected: 'reviewed',
      decision: 'needs_revision',
      grade: null,
      comment: 'Убери фамилии',
      defended: false,
    })
  })

  it('«Отметить защиту» asks only for the date, with the switch already on', async () => {
    await opened('Принять', 'defence')
    none('review-comment')
    none('review-mark-1')
    expect(at('review-defence-toggle').getAttribute('aria-checked')).toBe('true')
    await submit()
    expect(save.mock.calls).toEqual([
      [
        {
          expected: 'reviewed',
          decision: 'reviewed',
          grade: null,
          comment: null,
          defended: true,
          defendedOn: TODAY,
        },
      ],
    ])
    expect(at('toast').textContent).toContain(t.defenceSaved)
  })
})

describe('ReviewPanel: the ready phrases', () => {
  it('go where the caret stands and take nothing away', async () => {
    await opened('Вернуть')
    await type('Начало. Конец.')
    comment().setSelectionRange(7, 7)
    fireEvent.select(comment())
    await press(at('review-chip-sources'))
    expect(comment().value).toBe(`Начало. \n${t.chipSources}\nКонец.`)
    await press(at('review-chip-pii'))
    expect(comment().value).toBe(`Начало. \n${t.chipSources}\n${t.chipPii}\nКонец.`)
  })

  it('each one once: the chip says so, and a second tap changes nothing', async () => {
    await opened('Вернуть')
    await press(at('review-chip-great'))
    expect(at('review-chip-great').getAttribute('aria-disabled')).toBe('true')
    await press(at('review-chip-great'))
    expect(comment().value).toBe(t.chipGreat)
    await type('')
    expect(at('review-chip-great').getAttribute('aria-disabled')).toBeNull()
  })
})

describe('ReviewPanel: mistakes stand at their field, before anything is sent', () => {
  it('no mark: said at the group, and the focus goes there', async () => {
    await opened()
    await submit()
    expect(save).not.toHaveBeenCalled()
    expect(saysAbout(screen.getByRole('radiogroup', { name: t.mark }))).toContain(t.markRequired)
    expect(document.activeElement).toBe(at('review-mark-1'))
    await press(at('review-mark-5'))
    expect(screen.queryByText(t.markRequired)).toBeNull()
  })

  it('a return without a comment', async () => {
    await opened('Вернуть')
    await submit()
    expect(save).not.toHaveBeenCalled()
    expect(comment().getAttribute('aria-invalid')).toBe('true')
    expect(saysAbout(comment())).toContain(t.commentRequired)
    expect(document.activeElement).toBe(comment())
  })

  it('a day that has not come is said at once and is not sent; an empty one is said with the button', async () => {
    await opened()
    await press(at('review-mark-4'))
    await press(at('review-defence-toggle'))
    await setDate('2026-12-28')
    expect(saysAbout(at('review-defence-date'))).toContain(t.dateInFuture)
    await submit()
    expect(save).not.toHaveBeenCalled()

    await setDate('')
    expect(screen.queryByText(t.dateRequired)).toBeNull()
    await submit()
    expect(saysAbout(at('review-defence-date'))).toContain(t.dateRequired)
    expect(save).not.toHaveBeenCalled()

    await setDate(TODAY)
    await submit()
    expect(save.mock.calls[0]![0]).toMatchObject({ grade: 4, defended: true, defendedOn: TODAY })
  })

  it('a decision that hides the mistake is not held up by it', async () => {
    await opened()
    await press(at('review-defence-toggle'))
    await setDate('2027-01-01')
    await press(at('review-decision-needs_revision'))
    await type('Добавь выводы')
    await submit()
    expect(save).toHaveBeenCalledOnce()
  })
})

describe('ReviewPanel: what the server answers', () => {
  const fill = async () => {
    await press(at('review-mark-4'))
    await type('Сильная методика')
    await press(at('review-defence-toggle'))
  }

  it('saved: the sheet closes, a toast says it, the draft is empty', async () => {
    await opened()
    await fill()
    await submit()
    expect(save.mock.calls).toEqual([
      [
        {
          expected: 'submitted',
          decision: 'reviewed',
          grade: 4,
          comment: 'Сильная методика',
          defended: true,
          defendedOn: TODAY,
        },
      ],
    ])
    none('review-panel')
    expect(at('toast').textContent).toContain(t.saved)
    expect(onSaved).toHaveBeenCalledExactlyOnceWith(SAVED)
    expect(draft()).toMatchObject({ grade: null, comment: '', defended: null })
  })

  it('sent back: the toast does not speak of a mark', async () => {
    await opened('Вернуть')
    await type('Добавь выводы')
    await submit()
    expect(at('toast').textContent).toContain(ru.ui.saved)
    expect(at('toast').textContent).not.toContain(t.saved)
  })

  it('a refusal about a field stays in the open sheet, with everything that was typed', async () => {
    await opened()
    await fill()
    refused({ key: 'teacher.review.dateBeforeSubmit', field: 'defendedOn' })
    await submit()
    expect(saysAbout(at('review-defence-date'))).toContain(t.dateBeforeSubmit)
    expect(screen.queryByTestId('toast')).toBeNull()
    expect(comment().value).toBe('Сильная методика')
    expect(onRefused).not.toHaveBeenCalled()
  })

  it('any other refusal is said inside the open sheet, and nothing is lost', async () => {
    await opened()
    await fill()
    refused({ key: 'errors.generic' })
    await submit()
    expect(within(at('review-panel')).getByTestId('sheet-message').textContent).toContain(ru.errors.generic)
    expect(draft()).toMatchObject({ grade: 4, comment: 'Сильная методика' })
    expect(onSaved).not.toHaveBeenCalled()
  })

  it.each([
    ['errors.work_changed', undefined],
    ['teacher.review.alreadyDone', { name: 'Гульнара С.' }],
    ['teacher.review.withdrawn', undefined],
    ['teacher.initiatives.decided', undefined],
  ] as const)('%s: the sheet closes, what was typed is there when it opens again (G3)', async (key, values) => {
    await opened()
    await fill()
    refused({ key, values })
    await submit()
    none('review-panel')
    expect(onRefused).toHaveBeenCalledExactlyOnceWith({ key, values })
    expect(at('toast')).toBeTruthy()

    await press(screen.getByText('Принять'))
    expect(comment().value).toBe('Сильная методика')
    expect((at('review-mark-4') as HTMLInputElement).checked).toBe(true)
  })

  it('a screen that says a refusal itself gets no toast as well', async () => {
    await opened()
    await fill()
    onRefused.mockReturnValue(true)
    refused({ key: 'teacher.review.withdrawn' })
    await submit()
    expect(screen.queryByTestId('toast')).toBeNull()
  })

  it('a second press while it is being saved sends nothing', async () => {
    await opened()
    await fill()
    let answer: (result: ActionResult<ReviewSaved>) => void = () => {}
    save.mockReturnValueOnce(new Promise((resolve) => (answer = resolve)))
    await submit()
    await submit()
    expect(save).toHaveBeenCalledOnce()
    await act(async () => answer({ ok: true, data: SAVED }))
    none('review-panel')
  })
})

describe('ReviewPanel as a pane', () => {
  it('is a named form in its place on the page, with the same fields and the same check', async () => {
    show({ place: 'pane' })
    const form = screen.getByRole('form', { name: t.panelTitle })
    expect(form.closest('dialog')).toBeNull()
    await submit()
    expect(document.activeElement).toBe(at('review-mark-1'))
    await press(at('review-mark-3'))
    await type('Хорошо')
    await submit()
    expect(save.mock.calls[0]![0]).toMatchObject({ grade: 3, comment: 'Хорошо' })
    expect(at('toast').textContent).toContain(t.saved)
    expect(draft()).toMatchObject({ grade: null, comment: '' })
  })

  it('keeps everything when the work has changed under it', async () => {
    show({ place: 'pane' })
    await press(at('review-mark-3'))
    await type('Хорошо')
    refused({ key: 'errors.work_changed' })
    await submit()
    expect(draft()).toMatchObject({ grade: 3, comment: 'Хорошо' })
    expect(comment().value).toBe('Хорошо')
  })

  it('does not exist in a narrow window: there the sheet has the one form', async () => {
    show({ place: 'pane' })
    expect(screen.getAllByTestId('review-panel')).toHaveLength(1)
    mockMedia(false)
    await press(screen.getByText('Принять')) // opens the sheet, and everything is drawn again
    expect(screen.getAllByTestId('review-panel')).toHaveLength(1)
    expect(at('review-panel').closest('dialog')).not.toBeNull()
  })
})
