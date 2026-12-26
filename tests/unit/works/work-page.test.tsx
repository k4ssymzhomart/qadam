import { act, fireEvent, screen, waitFor, within } from '@testing-library/react'
import { redirect } from 'next/navigation'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { Toaster, ToastProvider } from '@/components/ui/toast'
import type { DraftCheck } from '@/features/works/draft-check'
import type { ActionResult } from '@/lib/errors'
import ru from '../../../messages/ru.json'
import { textOf } from '../p3/text-of'
import { inIntl, Navigates, renderWithIntl } from '../render'

const router = { push: vi.fn(), refresh: vi.fn(), back: vi.fn() }
vi.mock('next/navigation', async (original) => ({ ...(await original<object>()), useRouter: () => router }))
type Call<T = undefined> = (input: unknown) => Promise<ActionResult<T>>
const actions = {
  submitWork: vi.fn<Call<{ firstSubmit: boolean }>>(),
  withdrawWork: vi.fn<Call>(),
  deleteDraft: vi.fn<Call>(),
  setWorkPrivacy: vi.fn<Call>(),
  getWorkFileUrl: vi.fn<Call<{ url: string }>>(),
}
vi.mock('@/features/works/actions', () => actions)
vi.mock('@/features/teams/actions', () => ({ createTeamCall: vi.fn() }))
const createReport = vi.fn<Call>()
vi.mock('@/features/reports/actions', () => ({ createReport }))

const { WorkActions } = await import('@/features/works/components/work-actions')
const { WorkMenu } = await import('@/features/works/components/work-menu')
const { FeedbackCard } = await import('@/features/works/components/feedback-card')
const { WorkPrivacy } = await import('@/features/works/components/work-privacy')
const { WorkAuthor } = await import('@/features/works/components/work-author')
const { CallTeam, WantedRole, WorkTeam } = await import('@/features/works/components/work-team')
const { WorkAttachments } = await import('@/features/works/components/work-attachments')

const t = ru.projects
const by = (id: string) => screen.getByTestId(id)
const maybe = (id: string) => screen.queryByTestId(id)
const press = async (id: string) => {
  by(id).focus()
  await act(async () => void fireEvent.click(by(id)))
}
const gone = (id: string) => waitFor(() => expect(maybe(id)).toBeNull())
const refuse = (key: string, field?: string) => ({ ok: false, error: { key, field } }) as ActionResult<never>
const OK = { ok: true, data: undefined } as const
const inPage = (ui: React.ReactElement) => (
  <ToastProvider>
    <Navigates>{ui}</Navigates>
    <Toaster />
  </ToastProvider>
)

const writeText = vi.fn<(text: string) => Promise<void>>()
beforeEach(() => {
  vi.resetAllMocks()
  writeText.mockResolvedValue()
  const online = { onLine: { value: true } } // its getter wants the navigator itself
  vi.stubGlobal('navigator', Object.assign(Object.create(navigator, online), { clipboard: { writeText } }))
})
afterEach(() => vi.unstubAllGlobals())

type Props = Parameters<typeof WorkActions>[0]
const TEACHER = { id: 'teacher-1', name: 'Гульнара Сериковна' }
const ready: DraftCheck = {
  viewerId: 'me',
  isAuthor: true,
  version: 'v1',
  reviewers: [{ ...TEACHER, meta: null }],
  reviewer: null,
  missing: {},
  asksSurname: false,
}
const actionsOf = (over: Partial<Props['work']> = {}, draft: DraftCheck | null = null) =>
  inPage(
    <WorkActions
      work={{
        id: 'w-1',
        title: 'Умная теплица',
        shareHref: '/projects/w-1',
        status: 'draft',
        defended: false,
        round: 1,
        final: false,
        hidden: false,
        hasCertificate: false,
        handInAt: null,
        ...over,
      }}
      draft={draft}
    />,
  )
const show = (over?: Partial<Props['work']>, draft?: DraftCheck | null) => renderWithIntl(actionsOf(over, draft))
/** The black button: its words, and where it leads */
const ink = () =>
  [...by('work-actions').querySelectorAll('[data-variant="ink"]')].map((one) =>
    [textOf(one), one.getAttribute('href')].filter(Boolean).join(' → '),
  )

describe('one ink action by status (P4-S6)', () => {
  const defended = { status: 'reviewed', defended: true } as const
  it.each([
    ['draft', { status: 'draft' }, ['Отправить на проверку']],
    ['submitted', { status: 'submitted' }, []],
    ['needs_revision', { status: 'needs_revision' }, ['Доработать работу → /projects/w-1/edit']],
    ['reviewed', { status: 'reviewed' }, ['Поделиться ссылкой']],
    ['defended', { ...defended, hasCertificate: true }, ['Открыть грамоту → /me/certificates']],
    ['defended, but the certificate is not mine', defended, ['Поделиться ссылкой']],
    ['reviewed and hidden by the school', { status: 'reviewed', hidden: true }, []],
    [
      'a draft for the hackathon that is running',
      { status: 'draft', handInAt: 'h-1' },
      ['Загрузить материалы → /hackathons/h-1'],
    ],
  ] as [string, Partial<Props['work']>, string[]][])('%s', (_, work, expected) => {
    show(work, ready)
    expect(ink()).toEqual(expected)
    expect(textOf(by('work-status'))).toBe(t.status[work.status!])
  })

  it('names the round from the second on, and a defence', () => {
    show({ status: 'submitted' })
    expect([maybe('work-round'), maybe('work-defended')]).toEqual([null, null])
    show({ status: 'reviewed', round: 2, defended: true })
    expect([textOf(by('work-round')), textOf(by('work-defended'))]).toEqual(['Раунд 2', t.defended])
  })

  it('final materials stay with the teacher', () => {
    show({ status: 'submitted', final: true })
    expect(maybe('work-withdraw')).toBeNull()
    expect(screen.getByText(t.lockedFinal)).not.toBeNull()
  })
})

describe('sending a draft from its page (P4-S5)', () => {
  it('goes to the teacher it had before; the first one ever is celebrated', async () => {
    actions.submitWork.mockResolvedValue({ ok: true, data: { firstSubmit: true } })
    show({}, { ...ready, reviewer: TEACHER })
    await press('work-submit')
    expect(textOf(by('submit-sheet'))).toContain('Гульнара Сериковна')
    await press('submit-sheet-confirm')
    expect(actions.submitWork.mock.calls).toEqual([
      [{ workId: 'w-1', version: 'v1', reviewerId: 'teacher-1', noSurnameConfirmed: false }],
    ])
    expect(textOf(by('work-sent'))).toContain(t.sent.firstTitle)
    expect(by('work-sent-mine').getAttribute('href')).toBe('/projects?seg=works&chip=mine')
    await gone('submit-sheet')
    await press('work-sent-close')
    expect(maybe('work-sent')).toBeNull()
  })

  it('later ones get a line, and the keyboard goes on from the new status', async () => {
    const { rerender } = show({}, ready)
    actions.submitWork.mockImplementation(async () => {
      rerender(inIntl(actionsOf({ status: 'submitted' }))) // the page comes with the answer
      return { ok: true, data: { firstSubmit: false } }
    })
    await press('work-submit')
    await press('submit-sheet-confirm')
    expect(maybe('work-sent')).toBeNull()
    expect(textOf(by('toast'))).toContain(t.sent.title)
    await gone('submit-sheet')
    await waitFor(() => expect(document.activeElement?.contains(by('work-status'))).toBe(true))
    expect(document.activeElement).not.toBe(document.body)
  })

  it('an unfinished one is not sent: the sheet names what is missing and leads to the editor', async () => {
    const missing = {
      title: { key: 'projects.builder.errTitle' },
      files: { key: 'errors.file_or_link_required' },
    } satisfies DraftCheck['missing']
    show({}, { ...ready, missing })
    await press('work-submit')
    expect(maybe('submit-sheet')).toBeNull()
    expect(within(by('work-unfinished')).getAllByRole('listitem').map(textOf)).toEqual([
      t.builder.errTitle,
      ru.errors.file_or_link_required,
    ])
    expect(by('work-unfinished-edit').getAttribute('href')).toBe('/projects/w-1/edit')
    fireEvent.click(within(by('work-unfinished')).getByRole('button', { name: ru.ui.cancel }))
    await gone('work-unfinished')
    expect(actions.submitWork).not.toHaveBeenCalled()
  })

  it('a hidden name needs the word that no file holds the surname (N5)', async () => {
    actions.submitWork.mockResolvedValue({ ok: true, data: { firstSubmit: false } })
    show({}, { ...ready, asksSurname: true })
    await press('work-submit')
    await press('submit-sheet-confirm')
    expect(actions.submitWork).not.toHaveBeenCalled()
    expect(screen.getByText(t.builder.noSurnameRequired)).not.toBeNull()
    expect(document.activeElement).toBe(by('builder-no-surname'))
    await press('builder-no-surname')
    expect(screen.queryByText(t.builder.noSurnameRequired)).toBeNull()
    await press('submit-sheet-confirm')
    expect(actions.submitWork.mock.calls).toEqual([
      [{ workId: 'w-1', version: 'v1', reviewerId: undefined, noSurnameConfirmed: true }],
    ])
    await gone('submit-sheet')
  })

  it('asks for it after all when a teammate has added a file since', async () => {
    actions.submitWork.mockResolvedValueOnce(refuse('projects.builder.noSurnameRequired', 'noSurname'))
    show({}, ready)
    await press('work-submit')
    expect(maybe('builder-no-surname')).toBeNull()
    await press('submit-sheet-confirm')
    expect(by('submit-sheet').hasAttribute('open')).toBe(true)
    expect(screen.getAllByText(t.builder.noSurnameRequired)).toHaveLength(1)
    await waitFor(() => expect(document.activeElement).toBe(by('builder-no-surname')))
    expect(router.refresh).not.toHaveBeenCalled()
  })

  it('a refusal closes the sheet, says why and reads the page again', async () => {
    actions.submitWork.mockResolvedValue(refuse('errors.invalid_transition'))
    show({}, ready)
    await press('work-submit')
    await press('submit-sheet-confirm')
    await gone('submit-sheet')
    expect(textOf(by('toast'))).toContain(ru.errors.invalid_transition)
    expect(router.refresh).toHaveBeenCalledOnce()
    expect(maybe('work-sent')).toBeNull()
  })

  it('a lost connection keeps the sheet: another tap may do', async () => {
    actions.submitWork.mockRejectedValue(new Error('offline'))
    show({}, ready)
    await press('work-submit')
    await press('submit-sheet-confirm')
    expect(by('submit-sheet').hasAttribute('open')).toBe(true)
    expect(within(by('submit-sheet')).getByRole('alert').textContent).toBe(ru.errors.generic)
  })
})

describe('«Отозвать с проверки» (P4-S5)', () => {
  it('asks first', async () => {
    actions.withdrawWork.mockResolvedValue(OK)
    show({ status: 'submitted' })
    await press('work-withdraw')
    expect(textOf(by('work-withdraw-sheet'))).toContain(t.withdrawTitle)
    expect(actions.withdrawWork).not.toHaveBeenCalled()
    await press('confirm-sheet-confirm')
    expect(actions.withdrawWork.mock.calls).toEqual([[{ workId: 'w-1' }]])
    await gone('work-withdraw-sheet')
    expect(textOf(by('toast'))).toContain(t.withdrawn)
  })

  it('a teacher was faster: it says so and the page reads itself again', async () => {
    actions.withdrawWork.mockResolvedValue(refuse('errors.not_withdrawable'))
    show({ status: 'submitted' })
    await press('work-withdraw')
    await press('confirm-sheet-confirm')
    await gone('work-withdraw-sheet')
    expect(textOf(by('toast'))).toContain(ru.errors.not_withdrawable)
    expect(router.refresh).toHaveBeenCalledOnce()
  })
})

describe('passing the address on', () => {
  const address = `${window.location.origin}/projects/w-1`
  const share = vi.fn<(data: unknown) => Promise<void>>()

  it('copies it where the browser cannot share', async () => {
    show({ status: 'reviewed' })
    await press('work-share')
    expect(writeText.mock.calls).toEqual([[address]])
    expect(textOf(by('toast'))).toContain(t.shareCopied)
  })

  it('shares where it can; closing that sheet is no mistake', async () => {
    share.mockRejectedValue(new DOMException('closed', 'AbortError'))
    Object.assign(navigator, { share })
    show({ status: 'reviewed' })
    await press('work-share')
    expect(share.mock.calls).toEqual([[{ title: 'Умная теплица', url: address }]])
    expect([writeText.mock.calls, maybe('toast')]).toEqual([[], null])
  })

  it('copies when sharing is refused, and says when not even that is allowed', async () => {
    share.mockRejectedValue(new DOMException('no', 'NotAllowedError'))
    Object.assign(navigator, { share })
    show({ status: 'reviewed' })
    await press('work-share')
    expect(writeText).toHaveBeenCalledWith(address)
    writeText.mockRejectedValue(new Error('denied'))
    await press('work-share')
    expect(screen.getByText(ru.errors.generic)).not.toBeNull()
  })
})

describe('«···» of a work', () => {
  const menu = (own: Parameters<typeof WorkMenu>[0]['own']) =>
    renderWithIntl(
      inPage(
        <WorkMenu
          viewerId="me"
          work={{ id: 'w-1', title: 'Умная теплица', shareHref: '/explore/works/w-1' }}
          own={own}
          align="end"
        />,
      ),
    )
  const items = async () => {
    await press('work-menu')
    return screen.getAllByRole('menuitem').map(textOf)
  }

  it('offers what this person may do', async () => {
    const share = ru.volunteer.detail.shareLink
    const { unmount } = menu({ canEdit: true, canDelete: true })
    expect(await items()).toEqual([share, t.edit, ru.volunteer.detail.deleteDraft])
    unmount()
    const teammate = menu({ canEdit: true, canDelete: false })
    expect(await items()).toEqual([share, t.edit])
    teammate.unmount()
    const reviewed = menu({ canEdit: false, canDelete: false })
    expect(await items()).toEqual([share])
    reviewed.unmount()
    menu(null)
    expect(await items()).toEqual([share, ru.common.report.button])
  })

  it('gives the showcase address of a work that everybody may read', async () => {
    menu(null)
    await items()
    await press('work-menu-share')
    expect(writeText).toHaveBeenCalledWith(`${window.location.origin}/explore/works/w-1`)
  })

  it('deletes a draft after a question', async () => {
    actions.deleteDraft.mockResolvedValue(OK)
    menu({ canEdit: true, canDelete: true })
    await items()
    await press('work-menu-delete')
    expect(actions.deleteDraft).not.toHaveBeenCalled()
    await press('confirm-sheet-confirm')
    expect(actions.deleteDraft.mock.calls).toEqual([[{ workId: 'w-1' }]])
  })

  it('nothing of a deleted draft stays on the device: neither a text that was never saved nor its teacher', async () => {
    localStorage.clear()
    for (const key of ['me:w-1', 'me:w-1:reviewer', 'me:w-2']) localStorage.setItem(`qadam:work:${key}`, 'x')
    actions.deleteDraft.mockResolvedValueOnce(refuse('errors.generic'))
    menu({ canEdit: true, canDelete: true })
    await items()
    await press('work-menu-delete')
    await press('confirm-sheet-confirm')
    expect(localStorage.length).toBe(3)
    await gone('work-delete-sheet')

    vi.spyOn(console, 'error').mockImplementation(() => {}) // React reports what a boundary has caught
    actions.deleteDraft.mockImplementationOnce(async () => redirect('/projects'))
    await items()
    await press('work-menu-delete')
    await press('confirm-sheet-confirm')
    await screen.findByTestId('next-page')
    expect(Object.keys(localStorage)).toEqual(['qadam:work:me:w-2'])
  })

  it('a draft that was sent meanwhile stays, and the page says what it is now', async () => {
    actions.deleteDraft.mockResolvedValue(refuse('errors.invalid_transition'))
    menu({ canEdit: true, canDelete: true })
    await items()
    await press('work-menu-delete')
    await press('confirm-sheet-confirm')
    await gone('work-delete-sheet')
    expect(textOf(by('toast'))).toContain(ru.errors.invalid_transition)
    expect(router.refresh).toHaveBeenCalledOnce()
  })

  it('reports a work of somebody else to the school (P4-S20)', async () => {
    createReport.mockResolvedValue(OK)
    menu(null)
    await items()
    await press('report-open')
    await press('report-reason-plagiarism')
    await press('report-submit')
    expect(createReport.mock.calls).toEqual([
      [{ targetType: 'work', targetId: 'w-1', reason: 'plagiarism', details: '' }],
    ])
    expect(textOf(by('toast'))).toContain(ru.common.report.sent)
  })
})

describe('FeedbackCard (P4-S6)', () => {
  const card = (over: Partial<Parameters<typeof FeedbackCard>[0]['feedback']> = {}) => {
    const { unmount } = renderWithIntl(
      <FeedbackCard
        feedback={{
          decision: 'reviewed',
          reviewer: 'Гульнара Сериковна',
          grade: 4,
          date: '21 дек.',
          comment: 'Добавьте схему.',
          ...over,
        }}
      />,
    )
    const text = textOf(by('work-feedback'))
    unmount()
    return text
  }
  it('names the reviewer, the mark if there is one, the day and the words', () => {
    expect(card()).toBe(`${t.feedbackTitle}Гульнара Сериковна · Оценка 4 · 21 дек.Добавьте схему.`)
    expect(card({ grade: null })).toBe(`${t.feedbackTitle}Гульнара Сериковна · 21 дек.Добавьте схему.`)
    expect(card({ reviewer: null, comment: null })).toBe(`${t.feedbackTitle}Оценка 4 · 21 дек.`)
  })
})

describe('«Кто увидит работу» on the page (P4-S4)', () => {
  type Row = Parameters<typeof WorkPrivacy>[0]
  const me = { pseudonym: 'Star-9', name: 'Аружан С.', young: false }
  const row = (work: Partial<Row['work']>, signature: Row['signature'] = me) => {
    const { unmount } = renderWithIntl(
      inPage(
        <WorkPrivacy
          work={{
            id: 'w-1',
            visibility: 'school',
            authorDisplay: 'name',
            author: 'Аружан С.',
            status: 'draft',
            ...work,
          }}
          signature={signature}
          hasTeam={false}
          hasFiles={false}
        />,
      ),
    )
    const text = textOf(by('work-privacy'))
    unmount()
    return text
  }

  it('says who reads the work and how it is signed', () => {
    const { whoSees, signature, visibility, builder, showcaseAfterReview } = t
    expect(row({})).toBe(`${whoSees}${signature}: Аружан С.${visibility.school}`)
    expect(row({ authorDisplay: 'pseudonym', visibility: 'private' })).toBe(
      `${whoSees}${signature}: Псевдоним (Star-9)${visibility.private}`,
    )
    expect(row({ authorDisplay: 'anonymous', visibility: 'public' })).toBe(
      `${whoSees}${signature}: ${builder.signatureAnonymous}${showcaseAfterReview}${visibility.public}`,
    )
    expect(row({ visibility: 'public', status: 'reviewed' })).not.toContain(showcaseAfterReview)
  })

  it('tells a teammate no pseudonym', () => {
    expect(row({ authorDisplay: 'pseudonym' }, null)).toContain(`${t.signature}: ${ru.privacy.signature.pseudonym}`)
  })

  it('opens the sheet in every status', async () => {
    renderWithIntl(
      inPage(
        <WorkPrivacy
          work={{ id: 'w-1', visibility: 'school', authorDisplay: 'name', author: null, status: 'reviewed' }}
          signature={me}
          hasTeam={false}
          hasFiles={false}
        />,
      ),
    )
    const button = within(by('work-privacy')).queryByRole('button') ?? by('work-privacy')
    await act(async () => void fireEvent.click(button))
    expect(by('privacy-sheet').hasAttribute('open')).toBe(true)
  })
})

describe('WorkAuthor (docs/01 §6.9)', () => {
  const card = { name: 'Дана О.', avatar: null, grade: '9 класс', skills: ['python', 'дизайн'] }

  it('a name opens a small card without a way to anywhere', async () => {
    renderWithIntl(<WorkAuthor work={{ author: 'Дана О.', authorCard: card, school: 'Школа BINOM' }} />)
    const name = /^Об авторе: Дана О\.\s*Школа BINOM$/
    await act(async () => void fireEvent.click(screen.getByRole('button', { name })))
    const sheet = by('author-card')
    expect(textOf(sheet)).toContain('9 класс')
    expect(within(sheet).getAllByRole('listitem').map(textOf)).toEqual(['python', 'дизайн'])
    expect(within(sheet).queryByRole('link')).toBeNull()
    fireEvent.click(within(sheet).getByRole('button', { name: ru.ui.close }))
    await gone('author-card')
  })

  it.each([
    ['a pseudonym', 'Star-9', 'Star-9'],
    ['nobody', null, ru.privacy.signature.hidden],
  ])('%s opens nothing', (_, author, words) => {
    renderWithIntl(<WorkAuthor work={{ author, authorCard: null, school: 'Школа BINOM' }} />)
    expect(textOf(by('work-author'))).toContain(words)
    expect(screen.queryByRole('button')).toBeNull()
  })
})

describe('the team of a work', () => {
  it('names the people and leads to its page', () => {
    const members = [
      { name: 'Тимур К.', avatar: null },
      { name: null, avatar: null }, // the school no longer confirms this account
    ]
    renderWithIntl(<WorkTeam team={{ id: 't-1', name: 'Smart Astana', members, total: 5 } as never} />)
    expect(textOf(by('work-team'))).toContain(`Тимур К., ${ru.teams.member} +3`)
    const link = within(by('work-team')).queryByRole('link') ?? by('work-team')
    expect(link.getAttribute('href')).toBe('/teams/t-1')
  })

  it.each([
    ['analyst', 'Ищут: аналитик'],
    ['Аналитик', 'Ищут: аналитик'], // a word of the first teams
    ['Знаток DNS', 'Ищут: Знаток DNS'], // a role of their own stays as they have written it
  ])('says to others in the words of the card whom it looks for: %s', (role, words) => {
    renderWithIntl(<WantedRole wanted={{ teamId: 't-1', role }} />)
    expect(textOf(by('work-wanted'))).toBe(words)
    expect(within(by('work-wanted')).getByRole('link').getAttribute('href')).toBe('/teams/t-1')
  })

  it('a work without a team can look for one (P4-S9)', async () => {
    renderWithIntl(inPage(<CallTeam workId="w-1" anonymous={false} />))
    await press('teamcall-open')
    expect(by('teamcall-sheet').hasAttribute('open')).toBe(true)
    expect(maybe('teamcall-work')).toBeNull() // it is this work
  })

  it('an anonymous one says why it cannot', async () => {
    renderWithIntl(inPage(<CallTeam workId="w-1" anonymous />))
    const button = by('teamcall-open')
    expect(button.getAttribute('aria-disabled')).toBe('true')
    expect(document.getElementById(button.getAttribute('aria-describedby')!)?.textContent).toBe(
      t.builder.anonymousNoTeam,
    )
    await press('teamcall-open')
    expect(maybe('teamcall-sheet')).toBeNull()
  })
})

it('a file that is gone since: it says so, and the page reads itself again', async () => {
  actions.getWorkFileUrl.mockResolvedValue(refuse('errors.fileUnavailable'))
  const file = {
    id: 'f-1',
    position: 1,
    name: 'Файл 1 · DOCX',
    kind: 'docx',
    sizeLabel: '1 кБ',
    thumbUrl: null,
  } as const
  renderWithIntl(inPage(<WorkAttachments work={{ id: 'w-1', title: 'Умная теплица', files: [file], links: [] }} />))
  const save = t.files.downloadNamed.replace('{name}', 'Файл 1 · DOCX')
  await act(async () => void fireEvent.click(screen.getByRole('button', { name: save })))
  expect(actions.getWorkFileUrl.mock.calls).toEqual([[{ workId: 'w-1', fileId: 'f-1', download: true }]])
  expect(textOf(by('toast'))).toContain(ru.errors.fileUnavailable)
  expect(router.refresh).toHaveBeenCalledOnce()
})
