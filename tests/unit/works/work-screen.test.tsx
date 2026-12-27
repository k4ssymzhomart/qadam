import { fireEvent, screen } from '@testing-library/react'
import { createTranslator } from 'next-intl'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { ToastProvider } from '@/components/ui/toast'
import type { OwnWork, WorkForm, WorkPage } from '@/features/works/types'
import ru from '../../../messages/ru.json'
import { textOf } from '../p3/text-of'
import { renderWithIntl } from '../render'

// /projects/[id] for its different readers (P4-S6, P4-S7). What each of them may read is decided and tested in the
// queries; here: what the page makes of it.
vi.mock('next-intl/server', () => ({
  getTranslations: async (namespace: never) => createTranslator({ locale: 'ru', messages: ru, namespace }),
  getLocale: async () => 'ru',
}))
let request = new Headers()
vi.mock('next/headers', () => ({ headers: async () => request }))
vi.mock('next/navigation', async (original) => ({
  ...(await original<object>()),
  notFound: () => {
    throw new Error('NOT FOUND')
  },
  usePathname: () => '/projects/x',
  useRouter: () => ({ push: vi.fn(), refresh: vi.fn(), back: vi.fn() }),
}))
vi.mock('@/lib/auth/viewer', () => ({
  requireOnboarded: async () => ({ id: 'me', role: 'student', isStudentMember: true }),
}))
const queries = { getWorkPage: vi.fn(), getWorkForm: vi.fn() }
vi.mock('@/features/works/queries', () => queries)
vi.mock('@/features/works/actions', () => ({}))
vi.mock('@/features/teams/actions', () => ({}))
vi.mock('@/features/reports/actions', () => ({}))

const ROUTE = '@/app/(app)/(student)/projects/[id]/(work)'
const { default: WorkScreen, generateMetadata } = await import(`${ROUTE}/page`)
const { default: WorkLayout } = await import(`${ROUTE}/layout`)

const ID = '50000000-0000-4000-a000-000000000001'
const work = (over: Partial<WorkPage> = {}): WorkPage => ({
  id: ID,
  type: 'research',
  title: 'Качество воды в реке Есиль',
  description: 'Как мы измеряли воду.',
  subject: 'Химия',
  tags: ['вода'],
  links: [],
  files: [],
  coverUrl: null,
  status: 'reviewed',
  visibility: 'public',
  authorDisplay: 'name',
  author: 'Дана О.',
  authorCard: null,
  defended: false,
  reviewedOn: '12 дек. 2026 г.',
  school: 'Школа BINOM',
  wanted: null,
  own: null,
  ...over,
})
const own = (over: Partial<OwnWork> = {}): OwnWork => ({
  isAuthor: true,
  canEdit: false,
  round: 1,
  timeline: [
    { kind: 'reviewed', date: '12 дек.' },
    { kind: 'submitted', date: '10 дек.' },
    { kind: 'created', date: '9 дек.' },
  ],
  feedback: { decision: 'reviewed', reviewer: 'Гульнара Сериковна', comment: 'Отлично.', grade: 5, date: '12 дек.' },
  hidden: null,
  team: null,
  hackathon: null,
  final: false,
  hasCertificate: false,
  ...over,
})
const form = {
  values: {
    id: ID,
    type: 'research',
    title: 'Качество воды в реке Есиль',
    description: 'а'.repeat(120),
    subject: 'chemistry',
    tags: [],
    links: [],
    visibility: 'public',
    authorDisplay: 'name',
    reviewerId: null,
  },
  files: [],
  hackathon: null,
  reviewers: [],
  signature: { pseudonym: 'Star-9', name: 'Дана О.', young: false },
} as unknown as WorkForm

const open = async (over: Partial<WorkPage> = {}) => {
  queries.getWorkPage.mockResolvedValue(work(over))
  const ui = await WorkScreen({ params: Promise.resolve({ id: ID }) })
  return renderWithIntl(<ToastProvider>{ui}</ToastProvider>)
}
const maybe = (id: string) => screen.queryAllByTestId(id)[0] ?? null
const menu = () => {
  fireEvent.click(screen.getAllByTestId('work-menu')[0]!)
  return screen.getAllByRole('menuitem').map(textOf)
}

beforeEach(() => {
  vi.clearAllMocks()
  request = new Headers()
  queries.getWorkForm.mockResolvedValue(form)
})

describe('for somebody else', () => {
  it('is the work without marks, words of the teacher, status and history', async () => {
    await open()
    for (const id of ['work-status', 'work-feedback', 'work-timeline', 'work-privacy', 'work-actions', 'teamcall-open'])
      expect(maybe(id)).toBeNull()
    expect(textOf(maybe('work-author'))).toBe('ДОДана О.Школа BINOM')
    expect(textOf(maybe('work-page'))).toContain('Проверено · 12 дек. 2026 г.')
    expect(textOf(maybe('work-page'))).toContain('Как мы измеряли воду.')
    expect(maybe('work-page')!.querySelector('[data-variant="ink"]')).toBeNull()
    expect(queries.getWorkForm).not.toHaveBeenCalled()
    expect(menu()).toEqual([ru.volunteer.detail.shareLink, ru.common.report.button])
  })
})

describe('for the author and the team', () => {
  it('has the status, the feedback, who sees it and the history', async () => {
    await open({ own: own() })
    expect(textOf(maybe('work-status'))).toBe(ru.projects.status.reviewed)
    expect(textOf(maybe('work-feedback'))).toContain('Оценка 5')
    expect(textOf(maybe('work-privacy'))).toContain(ru.projects.visibility.public)
    expect(textOf(maybe('work-timeline'))).toMatch(/Проверено.*12 дек\..*Отправлено на проверку.*Черновик создан/)
    expect(maybe('work-author')).toBeNull()
    expect(menu()).toEqual([ru.volunteer.detail.shareLink])
  })

  it('a teammate hears the question about the files at once when the author is of grades 5–8', async () => {
    queries.getWorkForm.mockResolvedValue({ ...form, signature: null, young: true })
    const files = [{ id: 'f-1', name: 'Отчёт.pdf', kind: 'pdf' }] as WorkPage['files']
    await open({ visibility: 'school', files, own: own({ isAuthor: false }) })
    fireEvent.click(screen.getByTestId('work-privacy'))
    fireEvent.click(screen.getByTestId('builder-visibility-public'))
    expect(screen.queryByLabelText(ru.projects.noSurnameAuthor)).not.toBeNull()
  })

  it('a draft: only the author can delete it; a team can be called', async () => {
    const draft = { status: 'draft', reviewedOn: null } as const
    const { unmount } = await open({ ...draft, own: own({ canEdit: true, feedback: null, timeline: [] }) })
    expect(textOf(maybe('work-submit'))).toBe(ru.projects.submit)
    expect(maybe('teamcall-open')).not.toBeNull()
    expect(menu()).toContain(ru.volunteer.detail.deleteDraft)
    unmount()
    const team = { id: 't-1', name: 'Smart Astana', members: [], total: 3 }
    await open({ ...draft, own: own({ canEdit: true, isAuthor: false, feedback: null, timeline: [], team }) })
    expect(textOf(maybe('work-team'))).toContain('Smart Astana')
    expect(maybe('teamcall-open')).toBeNull()
    expect(menu()).toEqual([ru.volunteer.detail.shareLink, ru.projects.edit])
  })

  it('a draft of a hackathon team goes in on the page of the hackathon while that takes it', async () => {
    const at = (hackathonOpen: boolean) =>
      own({
        canEdit: true,
        feedback: null,
        team: { id: 't-1', name: 'Smart Astana', members: [], total: 3 },
        hackathon: { id: 'h-1', title: 'Smart City', open: hackathonOpen },
      })
    const { unmount } = await open({ status: 'draft', own: at(true) })
    expect(maybe('work-hand-in')!.getAttribute('href')).toBe('/hackathons/h-1')
    expect(screen.getByRole('link', { name: 'Для хакатона «Smart City»' })).not.toBeNull()
    expect(menu()).toEqual([ru.volunteer.detail.shareLink, ru.projects.edit]) // the team would lose what it has collected
    unmount()
    await open({ status: 'draft', own: at(false) })
    expect([maybe('work-hand-in'), textOf(maybe('work-submit'))]).toEqual([null, ru.projects.submit])
    expect(menu()).toContain(ru.volunteer.detail.deleteDraft)
  })

  it('hidden by the school: why, and the way to change it as long as there is one', async () => {
    const hidden = { reason: 'Есть номер телефона.' }
    const { unmount } = await open({ status: 'draft', own: own({ canEdit: true, hidden, feedback: null }) })
    expect(textOf(maybe('work-hidden'))).toContain('Причина: Есть номер телефона. Исправь')
    expect(maybe('work-hidden-fix')!.getAttribute('href')).toBe(`/projects/${ID}/edit`)
    unmount()
    const reviewed = await open({ own: own({ hidden }) })
    expect(maybe('work-hidden-fix')).toBeNull()
    expect(textOf(maybe('work-hidden'))).toContain(ru.projects.lockedReviewed)
    reviewed.unmount()
    await open({ own: own({ hidden: { reason: null } }) })
    expect(textOf(maybe('work-hidden'))).toContain(ru.projects.hiddenBodyNoReason)
  })

  it('hidden by reports until the school decides: says that, and neither how many nor who', async () => {
    const { unmount } = await open({ own: own({ hidden: 'reports' }) })
    expect(textOf(maybe('work-hidden'))).toBe(ru.projects.hidden.reports)
    expect(maybe('work-hidden-fix')).toBeNull()
    unmount()
    // Out of the showcase alone, its page says nothing: the school still sees it
    await open({ held: true, own: own() })
    expect(maybe('work-hidden')).toBeNull()
  })
})

describe('the address that is passed on', () => {
  const copied = async (over: Partial<WorkPage>) => {
    const writeText = vi.fn<(text: string) => Promise<void>>().mockResolvedValue()
    const online = { onLine: { value: true } }
    vi.stubGlobal('navigator', Object.assign(Object.create(navigator, online), { clipboard: { writeText } }))
    const { unmount } = await open(over)
    menu()
    fireEvent.click(screen.getByTestId('work-menu-share'))
    await vi.waitFor(() => expect(writeText).toHaveBeenCalledOnce())
    unmount()
    vi.unstubAllGlobals()
    return writeText.mock.calls[0]![0].replace(window.location.origin, '')
  }
  it('is the showcase only for a work that everybody can open there', async () => {
    expect(await copied({})).toBe(`/explore/works/${ID}`)
    expect(await copied({ visibility: 'school' })).toBe(`/projects/${ID}`)
    expect(await copied({ status: 'submitted', own: own() })).toBe(`/projects/${ID}`)
    expect(await copied({ own: own({ hidden: { reason: null } }) })).toBe(`/projects/${ID}`)
    expect(await copied({ own: own({ hidden: 'reports' }) })).toBe(`/projects/${ID}`)
  })

  it('is not the showcase while a report keeps the work out of it: nobody could open that page', async () => {
    expect(await copied({ held: true })).toBe(`/projects/${ID}`)
    expect(await copied({ held: true, own: own() })).toBe(`/projects/${ID}`)
  })
})

describe('a work that this person may not see', () => {
  const visit = (id = ID) => WorkScreen({ params: Promise.resolve({ id }) })
  const enter = () => WorkLayout({ children: 'the page', params: Promise.resolve({ id: ID }) })
  beforeEach(() => queries.getWorkPage.mockResolvedValue(null))

  it('is not found, and neither is anything that is no id', async () => {
    await expect(visit()).rejects.toThrow('NOT FOUND')
    queries.getWorkPage.mockClear()
    await expect(visit('1 or 1=1')).rejects.toThrow('NOT FOUND')
    expect(queries.getWorkPage).not.toHaveBeenCalled()
  })

  it('answers 404 to a visit by address: before the skeleton. Inside the app nobody waits for that.', async () => {
    request = new Headers({ 'sec-fetch-mode': 'navigate', 'sec-fetch-dest': 'document' })
    await expect(enter()).rejects.toThrow('NOT FOUND')
    // Through the service worker: it asks for the page like for any file, but still says that somebody goes there
    request = new Headers({ 'sec-fetch-mode': 'navigate', 'sec-fetch-dest': 'empty' })
    await expect(enter()).rejects.toThrow('NOT FOUND')
    request = new Headers({ 'sec-fetch-mode': 'cors', 'sec-fetch-dest': 'empty' })
    expect(await enter()).toBe('the page')
  })
})

it('the title of the tab names no work', async () => {
  expect(await generateMetadata()).toEqual({ title: `${ru.projects.page} · Qadam` })
})
