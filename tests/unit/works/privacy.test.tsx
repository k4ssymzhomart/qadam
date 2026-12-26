import { act, fireEvent, screen, waitFor, within } from '@testing-library/react'
import { useState } from 'react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { ToastProvider, Toaster } from '@/components/ui/toast'
import type { AuthorDisplay, WorkVisibility } from '@/features/works/types'
import type { ActionResult } from '@/lib/errors'
import ru from '../../../messages/ru.json'
import { textOf } from '../p3/text-of'
import { renderWithIntl } from '../render'

const actions = { setWorkPrivacy: vi.fn<(input: unknown) => Promise<ActionResult>>() }
vi.mock('@/features/works/actions', () => actions)

const { PrivacySheet } = await import('@/features/works/components/privacy-sheet')
const { SignatureField, VisibilityField } = await import('@/features/works/components/privacy-fields')
const { SubmitSheet } = await import('@/features/works/components/submit-sheet')

const t = ru.projects
const me = { pseudonym: 'Star-9', name: 'Аружан С.', young: false }
const by = (id: string) => screen.getByTestId(id)
const maybe = (id: string) => screen.queryByTestId(id)
const radio = (id: string) => by(id) as HTMLInputElement
const press = async (id: string) => {
  fireEvent.click(by(id))
  await act(async () => {})
}
/** The words of an option: its label, then its description */
const words = (id: string) => textOf(by(id).closest('label') ?? by(id).parentElement)

beforeEach(() => {
  vi.clearAllMocks()
  actions.setWorkPrivacy.mockResolvedValue({ ok: true, data: undefined })
})

describe('VisibilityField (P4-S4)', () => {
  const show = (value: WorkVisibility, reviewed = false) => {
    const onChange = vi.fn()
    renderWithIntl(<VisibilityField value={value} onChange={onChange} reviewed={reviewed} />)
    return onChange
  }

  it('asks who sees the work, one answer of three', () => {
    const onChange = show('school')
    const group = screen.getByRole('radiogroup', { name: t.whoSees })
    expect(
      within(group)
        .getAllByRole('radio')
        .map((one) => (one as HTMLInputElement).checked),
    ).toEqual([false, true, false])
    fireEvent.click(by('builder-visibility-private'))
    expect(onChange.mock.calls).toEqual([['private']])
  })

  it('says what «Открытая витрина» means before the review, and not after it', () => {
    show('public')
    expect(words('builder-visibility-public')).toBe(t.visibility.public + t.showcaseAfterReview)
  })
  it('has nothing to add once the work was reviewed', () => {
    show('public', true)
    expect(words('builder-visibility-public')).toBe(t.visibility.public)
  })
})

describe('SignatureField (P4-S3)', () => {
  type Props = Partial<Parameters<typeof SignatureField>[0]>
  const show = (props: Props = {}) => {
    const onChange = vi.fn()
    renderWithIntl(
      <SignatureField
        value="pseudonym"
        onChange={onChange}
        signature={me}
        hasTeam={false}
        visibility="school"
        {...props}
      />,
    )
    return onChange
  }

  it('reads as the work will be signed', () => {
    const onChange = show()
    expect(screen.getByRole('radiogroup', { name: t.signature })).not.toBeNull()
    expect(['pseudonym', 'name', 'anonymous'].map((one) => words(`builder-signature-${one}`))).toEqual([
      'Псевдоним (Star-9)',
      'Аружан С.',
      'Анонимно',
    ])
    fireEvent.click(by('builder-signature-anonymous'))
    expect(onChange.mock.calls).toEqual([['anonymous']])
  })

  it('has no empty brackets for a student without a pseudonym', () => {
    show({ signature: { ...me, pseudonym: '' } })
    expect(words('builder-signature-pseudonym')).toBe('Псевдоним')
  })

  it('cannot be anonymous with a team, and says why', () => {
    show({ hasTeam: true })
    expect(radio('builder-signature-anonymous').disabled).toBe(true)
    const group = screen.getByRole('radiogroup', { name: t.signature })
    const reason = document.getElementById(group.getAttribute('aria-describedby')!)
    expect(textOf(reason)).toBe(t.builder.teamNoAnonymous)
  })

  it.each([
    [true, 'name', 'public', true],
    [true, 'name', 'school', false],
    [true, 'pseudonym', 'public', false],
    [false, 'name', 'public', false],
  ] as [boolean, AuthorDisplay, WorkVisibility, boolean][])(
    'grades 5–8: %s, signature %s, %s → the note: %s',
    (young, value, visibility, shown) => {
      show({ signature: { ...me, young }, value, visibility })
      expect(maybe('signature-young-note') !== null).toBe(shown)
      if (shown) expect(textOf(by('signature-young-note'))).toBe(t.builder.youngPublic)
    },
  )
})

type SheetProps = Parameters<typeof PrivacySheet>[0]
const saved: Omit<SheetProps, 'open' | 'onClose'> = {
  workId: 'w-1',
  visibility: 'school',
  authorDisplay: 'name',
  signature: me,
  hasTeam: false,
  hasFiles: true,
  reviewed: false,
}
function Page(props: Partial<SheetProps>) {
  const [open, setOpen] = useState(false)
  return (
    <ToastProvider>
      <button type="button" data-testid="work-privacy" onClick={() => setOpen(true)} />
      <PrivacySheet {...saved} {...props} open={open} onClose={() => setOpen(false)} />
      <Toaster />
    </ToastProvider>
  )
}
const open = async (props: Partial<SheetProps> = {}) => {
  renderWithIntl(<Page {...props} />)
  await press('work-privacy')
}
const isOpen = () => (by('privacy-sheet') as HTMLDialogElement).open
const youngPublic = { visibility: 'public', signature: { ...me, young: true } } as const

describe('PrivacySheet', () => {
  it('starts with what is saved and sends only what has changed', async () => {
    await open()
    expect(radio('builder-visibility-school').checked).toBe(true)
    expect(radio('builder-signature-name').checked).toBe(true)
    await press('builder-visibility-public')
    expect(maybe('builder-no-surname')).toBeNull()
    await press('privacy-save')
    expect(actions.setWorkPrivacy.mock.calls).toEqual([[{ workId: 'w-1', visibility: 'public' }]])
    await waitFor(() => expect(isOpen()).toBe(false))
    expect(screen.getByText(ru.ui.saved)).not.toBeNull()
  })

  it('has nothing to send when nothing has changed', async () => {
    await open()
    await press('builder-visibility-public')
    await press('builder-visibility-school')
    await press('privacy-save')
    expect(actions.setWorkPrivacy).not.toHaveBeenCalled()
    await waitFor(() => expect(isOpen()).toBe(false))
  })

  it.each(['pseudonym', 'anonymous'] as const)(
    'from the name to %s: the files must not hold the surname',
    async (to) => {
      await open()
      await press(`builder-signature-${to}`)
      expect(radio('builder-no-surname').checked).toBe(false)
      await press('privacy-save')
      expect(actions.setWorkPrivacy).not.toHaveBeenCalled()
      expect(screen.getByText(t.builder.noSurnameRequired)).not.toBeNull()
      expect(document.activeElement).toBe(by('builder-no-surname'))

      await press('builder-no-surname')
      expect(screen.queryByText(t.builder.noSurnameRequired)).toBeNull()
      await press('privacy-save')
      expect(actions.setWorkPrivacy.mock.calls).toEqual([
        [{ workId: 'w-1', authorDisplay: to, noSurnameConfirmed: true }],
      ])
    },
  )

  const ofAuthor = [t.noSurname, t.builder.noSurnameRequired] as const
  const ofTeammate = [t.noSurnameAuthor, t.builder.noSurnameAuthorRequired] as const
  it.each([
    ['the author', { signature: { ...me, young: true } }, ofAuthor],
    ['a teammate', { signature: null, hasTeam: true, young: true }, ofTeammate],
  ])('from the school to everybody, grades 5–8: asks %s, too', async (_, props, [question, missing]) => {
    await open(props)
    expect(maybe('builder-no-surname')).toBeNull()
    await press('builder-visibility-public')
    await press('privacy-save')
    expect(actions.setWorkPrivacy).not.toHaveBeenCalled()
    expect(screen.getByLabelText(question)).toBe(by('builder-no-surname'))
    expect(screen.getByText(missing)).not.toBeNull()

    await press('builder-visibility-private') // the school may read the name
    expect(maybe('builder-no-surname')).toBeNull()
    await press('builder-visibility-public')
    await press('builder-no-surname')
    await press('privacy-save')
    expect(actions.setWorkPrivacy.mock.calls).toEqual([
      [{ workId: 'w-1', visibility: 'public', noSurnameConfirmed: true }],
    ])
  })

  it('asks a teammate also when only the server knows of which grade the author is', async () => {
    const refusal = { key: 'projects.builder.noSurnameAuthorRequired', field: 'noSurname' }
    actions.setWorkPrivacy.mockResolvedValueOnce({ ok: false, error: refusal })
    await open({ signature: null, hasTeam: true })
    await press('builder-visibility-public')
    await press('privacy-save')
    expect(actions.setWorkPrivacy.mock.calls).toEqual([[{ workId: 'w-1', visibility: 'public' }]])
    expect(screen.getAllByText(t.builder.noSurnameAuthorRequired)).toHaveLength(1)
    await press('builder-no-surname')
    await press('privacy-save')
    expect(actions.setWorkPrivacy).toHaveBeenLastCalledWith({
      workId: 'w-1',
      visibility: 'public',
      noSurnameConfirmed: true,
    })
  })

  it('asks after all when the server knows of a file that the page does not', async () => {
    const refusal = { key: 'projects.builder.noSurnameRequired', field: 'noSurname' }
    actions.setWorkPrivacy.mockResolvedValueOnce({ ok: false, error: refusal })
    await open({ hasFiles: false })
    await press('builder-signature-pseudonym')
    await press('privacy-save')
    expect(actions.setWorkPrivacy.mock.calls).toEqual([[{ workId: 'w-1', authorDisplay: 'pseudonym' }]])
    expect(isOpen()).toBe(true)
    expect(screen.getAllByText(t.builder.noSurnameRequired)).toHaveLength(1)
    await waitFor(() => expect(document.activeElement).toBe(by('builder-no-surname')))

    // Only for as long as the name is to go
    await press('builder-signature-name')
    expect(maybe('builder-no-surname')).toBeNull()
    await press('builder-signature-pseudonym')
    await press('builder-no-surname')
    await press('privacy-save')
    expect(actions.setWorkPrivacy).toHaveBeenLastCalledWith({
      workId: 'w-1',
      authorDisplay: 'pseudonym',
      noSurnameConfirmed: true,
    })
    await waitFor(() => expect(isOpen()).toBe(false))
  })

  it.each([
    ['there are no files', { hasFiles: false }, 'pseudonym'],
    ['the name was not shown before', { authorDisplay: 'pseudonym' }, 'anonymous'],
    ['the name appears', { authorDisplay: 'anonymous' }, 'name'],
    // Outsiders have not read it before either
    ['it appears for the school', { ...youngPublic, authorDisplay: 'pseudonym' }, 'name'],
  ] as [string, Partial<SheetProps>, AuthorDisplay][])('does not ask about the files when %s', async (_, props, to) => {
    await open(props)
    await press(`builder-signature-${to}`)
    expect(maybe('builder-no-surname')).toBeNull()
    await press('privacy-save')
    expect(actions.setWorkPrivacy).toHaveBeenCalledWith({ workId: 'w-1', authorDisplay: to })
  })

  it('shows a teammate the visibility only', async () => {
    await open({ signature: null, hasTeam: true })
    expect(maybe('builder-signature-name')).toBeNull()
    expect(screen.queryByRole('radiogroup', { name: t.signature })).toBeNull()
    expect(screen.getByText(t.privacyOnlyAuthor)).not.toBeNull()
    await press('builder-visibility-private')
    await press('privacy-save')
    expect(actions.setWorkPrivacy).toHaveBeenCalledWith({ workId: 'w-1', visibility: 'private' })
  })

  it('stays open after a refusal with the reason in it; the choice is kept', async () => {
    actions.setWorkPrivacy.mockResolvedValue({ ok: false, error: { key: 'projects.privacyOnlyAuthor' } })
    await open()
    await press('builder-signature-pseudonym')
    await press('builder-no-surname')
    await press('privacy-save')
    expect(isOpen()).toBe(true)
    expect(within(by('privacy-sheet')).getByRole('alert').textContent).toBe(t.privacyOnlyAuthor)
    expect(radio('builder-signature-pseudonym').checked).toBe(true)
    expect(radio('builder-no-surname').checked).toBe(true)
  })

  it('forgets what was not saved', async () => {
    await open()
    await press('builder-visibility-public')
    fireEvent.click(screen.getByRole('button', { name: ru.ui.cancel }))
    await waitFor(() => expect(radio('builder-visibility-school').checked).toBe(true))
    expect(actions.setWorkPrivacy).not.toHaveBeenCalled()
  })
})

describe('SubmitSheet (P4-S5)', () => {
  type Props = Partial<Parameters<typeof SubmitSheet>[0]>
  const show = (props: Props = {}) => {
    const calls = { onClose: vi.fn(), onConfirm: vi.fn() }
    renderWithIntl(<SubmitSheet open reviewer={null} again={false} pending={false} {...calls} {...props} />)
    return calls
  }

  it('says who reads the work and how long it takes', () => {
    const { onConfirm } = show()
    expect(screen.getByRole('dialog', { name: t.submitSheet.title })).toBe(by('submit-sheet'))
    expect(textOf(by('submit-sheet'))).toContain('Проверит: любой учитель школы')
    expect(textOf(by('submit-sheet'))).toContain('Обычно проверяют за 3 дн.')
    expect(textOf(by('submit-sheet-confirm'))).toBe('Отправить на проверку')
    fireEvent.click(by('submit-sheet-confirm'))
    expect(onConfirm).toHaveBeenCalledTimes(1)
  })

  it('names the teacher who was picked; the second time it is «Отправить повторно»', () => {
    show({ reviewer: 'Гульнара С.', again: true })
    expect(textOf(by('submit-sheet'))).toContain('Проверит: Гульнара С.')
    expect(textOf(by('submit-sheet-confirm'))).toBe('Отправить повторно')
  })

  it('cannot be sent twice or closed while it sends', () => {
    const { onClose, onConfirm } = show({ pending: true })
    fireEvent.click(by('submit-sheet-confirm'))
    fireEvent(by('submit-sheet'), new Event('cancel', { cancelable: true }))
    expect((screen.getByRole('button', { name: ru.ui.cancel }) as HTMLButtonElement).disabled).toBe(true)
    expect(onClose).not.toHaveBeenCalled()
    expect(onConfirm).not.toHaveBeenCalled()
  })
})
