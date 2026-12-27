import { act, cleanup, fireEvent, screen, waitFor, within } from '@testing-library/react'
import { redirect } from 'next/navigation'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { ToastProvider } from '@/components/ui/toast'
import { brand } from '@/config/brand'
import { HackathonList } from '@/features/explore/components/hackathon-list'
import { PublicJoin } from '@/features/explore/components/public-join'
import { publicMetadata } from '@/features/explore/metadata'
import type { PublicHackathonCard } from '@/features/explore/types'
import type { PublicWork } from '@/features/works/types'
import type { Viewer } from '@/lib/auth/viewer'
import type { ActionResult } from '@/lib/errors'
import ru from '../../../messages/ru.json'
import { textOf } from '../p3/text-of'
import { renderWithIntl } from '../render'

// One item of the showcase: the way from an action into the app (P4-S18), the files of a work (P4-S17) and the sheet of a
// hackathon (P4-S19). What a guest may see at all is decided by the functions of the database.
const getPublicWorkFileUrl = vi.fn<(input: unknown) => Promise<ActionResult<{ url: string }>>>()
vi.mock('@/features/works/actions', () => ({ getPublicWorkFileUrl }))
const getViewer = vi.fn<() => Promise<Viewer | null>>()
vi.mock('@/lib/auth/viewer', () => ({ getViewer }))

const { OpenWork, PublicFiles } = await import('@/features/explore/components/public-files')
const { getVisitor } = await import('@/features/explore/visitor')

const id = '20000000-0000-4000-a000-000000000002'
const find = (testId: string) => screen.queryByTestId(testId)
const href = (testId: string) => screen.getByTestId(testId).getAttribute('href')

beforeEach(() => vi.clearAllMocks())

describe('PublicJoin (P4-S18)', () => {
  type State = Parameters<typeof PublicJoin>[0]['initiative']['state']
  const show = (state: State, role: Viewer['role'] | null) =>
    renderWithIntl(
      <PublicJoin
        initiative={{ id, state, over: state === 'past', format: 'online', hoursLabel: '2' }}
        visitor={role && { role }}
      />,
    )
  const words = () => textOf(screen.getByTestId('public-join'))

  it('takes a guest to the sign-up of a student, which knows where they came from and where to go on', () => {
    show('open', null)
    const signup = new URL(href('public-initiative-join')!, 'https://q.test')
    expect(signup.pathname).toBe('/signup')
    expect(Object.fromEntries(signup.searchParams)).toEqual({
      role: 'student',
      src: 'showcase',
      next: `/volunteer/${id}`,
    })
    expect(words()).toContain(ru.explore.joinNote)
    const login = new URL(href('public-initiative-login')!, 'https://q.test')
    expect([login.pathname, login.searchParams.get('next')]).toEqual(['/login', `/volunteer/${id}`])
  })

  it('takes a signed-in student straight to the action', () => {
    show('open', 'student')
    expect(href('public-initiative-join')).toBe(`/volunteer/${id}`)
    expect(find('public-initiative-login')).toBeNull()
    expect(words()).not.toContain(ru.explore.joinNote)
  })

  it.each(['teacher', 'committee', 'admin'] as const)('only says to a %s who can sign up', (role) => {
    show('open', role)
    expect(words()).toContain(ru.explore.joinNote)
    expect(screen.queryAllByRole('link')).toEqual([])
  })

  it.each([
    ['past', ru.volunteer.past],
    ['full', ru.volunteer.full],
    ['closed', ru.volunteer.closed],
  ] as const)('offers nobody to sign up when it is %s', (state, said) => {
    for (const role of [null, 'student', 'teacher'] as const) {
      const { unmount } = show(state, role)
      expect(words()).toContain(said)
      expect(words()).not.toContain(ru.explore.joinNote)
      expect(find('public-initiative-join')).toBeNull()
      // It may have a waitlist, or be theirs: the page in the app knows
      expect(find('public-initiative-login') !== null).toBe(state === 'full' && role === null)
      if (role === 'student') expect(href('public-initiative-open')).toBe(`/volunteer/${id}`)
      else expect(find('public-initiative-open')).toBeNull()
      unmount()
    }
  })
})

describe('the files and links of a public work (P4-S17)', () => {
  const pdf: PublicWork['files'][number] = {
    id: 'f-1',
    position: 1,
    kind: 'pdf',
    name: 'Файл 1 · PDF',
    sizeLabel: '1,8 МБ',
    thumbUrl: null,
  }
  const link: PublicWork['links'][number] = { url: 'https://github.com/x/y', label: 'github.com', kind: 'repo' }
  const show = (work: Partial<Pick<PublicWork, 'files' | 'links'>>) => {
    const whole = { id, title: 'Вода', files: [], links: [], ...work }
    return renderWithIntl(
      <ToastProvider>
        <OpenWork work={whole} />
        {whole.files.length > 0 && <PublicFiles work={whole} />}
      </ToastProvider>,
    )
  }

  it('«Открыть работу» asks for its first file, as a guest', async () => {
    getPublicWorkFileUrl.mockResolvedValue({ ok: true, data: { url: 'https://storage.test/f-1' } })
    show({ files: [pdf, { ...pdf, id: 'f-2', position: 2, name: 'Файл 2 · PDF' }], links: [link] })
    const rows = screen.getAllByTestId('public-work-file')
    expect(rows.map((row) => /Файл \d · PDF/.exec(textOf(row))?.[0])).toEqual(['Файл 1 · PDF', 'Файл 2 · PDF'])
    await act(async () => void fireEvent.click(screen.getByTestId('public-work-open')))
    expect(await screen.findByTestId('file-preview')).not.toBeNull()
    await waitFor(() =>
      expect(getPublicWorkFileUrl.mock.calls).toEqual([[{ workId: id, fileId: 'f-1', download: false }]]),
    )
  })

  it('opens the first link when there is no file: elsewhere, without a word about where from', () => {
    show({ links: [link, { ...link, url: 'https://youtu.be/z' }] })
    const button = screen.getByTestId('public-work-open')
    expect([button.getAttribute('href'), button.getAttribute('target')]).toEqual([link.url, '_blank'])
    expect(button.getAttribute('rel')!.split(' ').sort()).toEqual(['nofollow', 'noopener', 'noreferrer', 'ugc'])
    expect(textOf(button)).toBe(`${ru.projects.files.openMain} ${ru.ui.newTab}`)
  })

  it('has no button when there is nothing to open', () => {
    show({})
    expect(find('public-work-open')).toBeNull()
  })
})

describe('HackathonList (P4-S19)', () => {
  const hackathon: PublicHackathonCard = {
    id: 'h-1',
    href: '/hackathons/h-1',
    title: 'Smart City Hack',
    summary: 'Решения для города',
    status: 'registration_open',
    dates: '20–21 дек.',
    teamSize: null,
    registrationUntil: '18 дек., 18:00',
    partners: [{ name: 'BI Group', sealUrl: null }],
    teams: 4,
    results: [],
  }
  const open = async (item: PublicHackathonCard) => {
    renderWithIntl(<HackathonList hackathons={[item]} />)
    const card = within(screen.getByTestId('hackathon-card'))
    // There is no page for a guest: the card is a button
    expect(card.queryByRole('link')).toBeNull()
    await act(async () => void fireEvent.click(card.getByRole('button', { name: item.title })))
    return screen.getByTestId<HTMLDialogElement>('hackathon-sheet')
  }

  it('opens what is announced: title, summary, status, dates, deadline, partner, teams', async () => {
    const sheet = await open(hackathon)
    expect(sheet.open).toBe(true)
    for (const words of [
      hackathon.title,
      hackathon.summary,
      ru.hackathons.status.registration_open,
      hackathon.dates,
      'Регистрация до 18 дек., 18:00',
      'BI Group',
      'Команд: 4',
    ])
      expect(textOf(sheet)).toContain(words)
    await act(async () => void fireEvent.click(within(sheet).getByRole('button', { name: ru.ui.close })))
    await waitFor(() => expect(sheet.open).toBe(false))
  })

  it('leaves out what is not known', async () => {
    const sheet = await open({ ...hackathon, summary: null, registrationUntil: null, partners: [], teams: null })
    expect(within(sheet).getAllByRole('listitem').map(textOf)).toEqual([hackathon.dates])
    expect(textOf(sheet)).not.toContain(ru.hackathons.partners)
    expect(within(sheet).queryByTestId('hackathon-results')).toBeNull()
  })

  // P7-S4
  it('says how many people a team has', async () => {
    const said = async (teamSize: PublicHackathonCard['teamSize']) => {
      const sheet = await open({ ...hackathon, teamSize })
      const facts = within(sheet).getAllByRole('listitem').map(textOf)
      cleanup()
      return facts.find((words) => words?.includes('Команд: 4'))
    }
    expect(await said({ min: 2, max: 4 })).toBe('Команды 2–4 человека · Команд: 4')
    expect(await said({ min: 3, max: 3 })).toBe('Команды из 3 человек · Команд: 4')
  })

  it('once it is finished: the places by the name of the team', async () => {
    const sheet = await open({
      ...hackathon,
      status: 'finished',
      results: [
        { rank: 1, team: 'Smart Astana' },
        { rank: 3, team: 'Аралим' },
      ],
    })
    const results = within(sheet).getByTestId('hackathon-results')
    expect(textOf(results)).toContain(ru.hackathons.stage.results)
    expect(within(results).getAllByRole('listitem').map(textOf)).toEqual(['1 местоSmart Astana', '3 местоАралим'])
  })
})

describe('publicMetadata', () => {
  it('names the item and the product, and leaves the robots to the root', () => {
    expect(publicMetadata('Качество воды')).toEqual({
      title: `Качество воды · ${brand.name}`,
      description: null,
      openGraph: { title: 'Качество воды', siteName: brand.name },
    })
  })
})

describe('getVisitor', () => {
  it('is somebody without an account when the profile cannot be read, and lets Next.js have its own errors', async () => {
    const viewer = { id: 'me', role: 'student' } as Viewer
    getViewer.mockResolvedValueOnce(viewer)
    expect(await getVisitor()).toBe(viewer)
    getViewer.mockRejectedValueOnce(new Error('timeout'))
    expect(await getVisitor()).toBeNull()
    getViewer.mockImplementationOnce(async () => redirect('/login'))
    await expect(getVisitor()).rejects.toThrow('NEXT_REDIRECT')
  })
})
