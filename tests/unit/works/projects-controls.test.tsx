import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { startTransition, use, useEffect, useState, type ComponentProps } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { Toaster, ToastProvider } from '@/components/ui/toast'
import { WORK_SUBJECTS } from '@/config/subjects'
import { PAGES_MAX, parseProjects } from '@/features/works/feed-state'
import ru from '../../../messages/ru.json'
import { textOf } from '../p3/text-of'
import { renderWithIntl } from '../render'

// Segments, chips and «Показать ещё» of /projects and /hackathons (P4 §6, P4-S8). What a list holds is tested with the
// queries.
let visit: (address: string | Promise<string>) => void
const router = {
  push: vi.fn((address: string) => visit(address)),
  replace: vi.fn((address: string) => visit(address)),
  refresh: vi.fn(),
}
vi.mock('next/navigation', async (original) => ({ ...(await original<object>()), useRouter: () => router }))
// There is no router of Next here to follow a link
type LinkProps = ComponentProps<'a'> & { prefetch?: boolean; onNavigate?: (event: { preventDefault(): void }) => void }
vi.mock('next/link', () => ({
  default: ({ onNavigate, prefetch, ...rest }: LinkProps) => (
    <a
      {...rest}
      data-prefetch={prefetch}
      onClick={(event) => {
        event.preventDefault()
        onNavigate?.({ preventDefault: () => {} })
      }}
    />
  ),
}))
vi.mock('@/features/onboarding/actions', () => ({ submitSchoolJoinCode: vi.fn() }))
vi.mock('@/features/teams/actions', () => ({ createTeamCall: vi.fn() }))

const { NoWorksFound, ProjectsControls, ShowMoreWorks } = await import('@/features/works/components/projects-controls')
const { NewWork, NoWorksYet, OpenTeamCall, SchoolCard } = await import('@/features/works/components/projects-start')
const { useKeepPlace } = await import('@/features/works/components/use-keep-place')

const PAGE = 3
/** The page: reads its state from the address, as the server does */
function Page({ start, total }: { start: string; total: number }) {
  const [address, setAddress] = useState<string | Promise<string>>(start)
  useEffect(() => {
    visit = setAddress
  }, [])
  const url = new URL(typeof address === 'string' ? address : use(address), 'https://q.test')
  const hackathons = url.pathname === '/hackathons'
  const state = parseProjects(Object.fromEntries(url.searchParams), hackathons ? 'hackathons' : undefined)
  const shown = Math.min(state.page * PAGE, total)
  const more = total > shown
  return (
    // Another route is another page
    <ProjectsControls key={url.pathname} state={state} found={state.seg === 'works' ? { shown, more } : null}>
      {total === 0 ? (
        <NoWorksFound />
      ) : (
        <>
          {Array.from({ length: shown }, (_, i) => (
            <article key={i}>
              <h2>
                <a href={`/projects/${i + 1}`}>{`Работа ${i + 1}`}</a>
              </h2>
            </article>
          ))}
          {state.chip === 'mine' && (
            <table>
              <tbody>
                {Array.from({ length: shown }, (_, i) => (
                  <tr key={i}>
                    <th scope="row">
                      <a href={`/projects/${i + 1}`}>{`Строка ${i + 1}`}</a>
                    </th>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
          <ShowMoreWorks shown={shown} more={more} />
        </>
      )}
    </ProjectsControls>
  )
}
const show = (start = '/projects', total = 8) =>
  renderWithIntl(
    <ToastProvider>
      <Page start={start} total={total} />
      <Toaster />
    </ToastProvider>,
  )
const by = (id: string) => screen.getByTestId(id)
const maybe = (id: string) => screen.queryByTestId(id)
const tap = (id: string) => {
  by(id).focus()
  fireEvent.click(by(id))
}
const chosen = () =>
  [
    ...screen.getAllByTestId(/^projects-chip-/).filter((chip) => chip.hasAttribute('aria-current')),
    ...screen.getAllByTestId(/^projects-subject-/).filter((chip) => chip.getAttribute('aria-pressed') === 'true'),
  ].map((chip) => chip.dataset.testid!.replace(/^projects-(chip|subject)-/, ''))
const online = (value: boolean) => {
  vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(value)
  act(() => void window.dispatchEvent(new Event(value ? 'online' : 'offline')))
}
const steps = () => router.push.mock.calls.map(([address]) => address)

beforeEach(() => {
  vi.clearAllMocks()
  Element.prototype.scrollIntoView = vi.fn() // not in jsdom
})
afterEach(() => vi.restoreAllMocks())

describe('the segments', () => {
  it('are tabs with an address each; the chips belong to the works', () => {
    show('/projects?chip=project&subject=chemistry')
    const tabs = screen.getAllByRole('tab')
    expect(tabs.map(textOf)).toEqual([
      ru.projects.segment.works,
      ru.projects.segment.teams,
      ru.projects.segment.hackathons,
    ])
    expect(by('projects-list').getAttribute('aria-labelledby')).toBe(tabs[0]!.id)
    tap('projects-segment-teams')
    expect(maybe('projects-chips')).toBeNull()
    expect(by('projects-segment-teams').getAttribute('aria-selected')).toBe('true')
    tap('projects-segment-works')
    expect(chosen()).toEqual(['all'])
    expect(steps()).toEqual(['/projects?seg=teams', '/projects'])
  })

  it('«Хакатоны» is another page: there the keyboard goes on from the same tab', () => {
    show()
    tap('projects-segment-hackathons')
    expect(steps()).toEqual(['/hackathons'])
    expect(document.activeElement).toBe(by('projects-segment-hackathons'))
    tap('projects-segment-teams')
    expect(document.activeElement).toBe(by('projects-segment-teams'))
  })

  it('after a change of mind on the way there the next visit begins with no focus', async () => {
    // The server is slow: until it answers the page stays
    router.push.mockImplementationOnce(() => startTransition(() => visit(new Promise(() => {}))))
    const { unmount } = show()
    await act(async () => tap('projects-segment-hackathons'))
    expect(by('projects-segment-hackathons').getAttribute('aria-selected')).toBe('true')
    await act(async () => tap('projects-segment-works'))
    expect(steps()).toEqual(['/hackathons', '/projects'])
    unmount()
    show()
    expect(document.activeElement).toBe(document.body)
  })
})

describe('the chips (P4-S8)', () => {
  it('are steps in the history and start from the first page', () => {
    show('/projects?page=2')
    tap('projects-chip-research')
    expect(router.push).toHaveBeenLastCalledWith('/projects?chip=research', { scroll: false })
    tap('projects-subject-biology')
    expect(chosen()).toEqual(['research', 'biology'])
    tap('projects-chip-mine')
    expect(chosen()).toEqual(['mine', 'biology'])
    expect(steps()).toEqual([
      '/projects?chip=research',
      '/projects?chip=research&subject=biology',
      '/projects?chip=mine&subject=biology',
    ])
  })

  it('a second tap takes a subject off; «Все» takes everything off', () => {
    show('/projects?chip=project&subject=physics')
    tap('projects-subject-physics')
    expect(chosen()).toEqual(['project'])
    tap('projects-subject-math')
    tap('projects-chip-all')
    expect(chosen()).toEqual(['all'])
    expect(steps().at(-1)).toBe('/projects')
  })

  it('with a subject alone nothing says «Все»', () => {
    show('/projects?subject=physics')
    expect(chosen()).toEqual(['physics'])
    expect(screen.getAllByTestId(/^projects-subject-/)).toHaveLength(WORK_SUBJECTS.length)
  })

  it('the types are links with an address of their own, which nobody asks for ahead', () => {
    show('/projects?subject=physics')
    expect(by('projects-chip-project').getAttribute('href')).toBe('/projects?chip=project&subject=physics')
    expect(by('projects-chip-all').getAttribute('href')).toBe('/projects')
    expect(by('projects-chip-project').dataset.prefetch).toBe('false')
  })

  it('do nothing on the list that is there, and say so without a connection', () => {
    show('/projects?chip=project')
    tap('projects-chip-project')
    online(false)
    tap('projects-chip-research')
    expect(router.push).not.toHaveBeenCalled()
    expect(chosen()).toEqual(['project'])
    expect(screen.getByText(ru.ui.offlineAction)).not.toBeNull()
    online(true)
    tap('projects-chip-research')
    expect(steps()).toEqual(['/projects?chip=research'])
    expect(screen.queryByText(ru.ui.offlineAction)).toBeNull()
  })

  it('say aloud how many works they have found', () => {
    show('/projects', 8)
    const said = () => screen.getAllByRole('status').map(textOf).filter(Boolean)
    expect(said()).toEqual([ru.explore.foundMore.replace('{n}', '3')])
    act(() => visit('/projects?page=3'))
    expect(said()).toEqual([ru.ui.found.replace('{n}', '8')])
    act(() => visit('/projects?seg=teams'))
    expect(said()).toEqual([])
  })

  it('another list starts at its top, also for somebody far down', () => {
    show()
    vi.spyOn(by('projects-list'), 'getBoundingClientRect').mockReturnValue({ top: -900 } as DOMRect)
    tap('projects-chip-research')
    expect(Element.prototype.scrollIntoView).toHaveBeenCalledOnce()
  })
})

describe('«Показать ещё»', () => {
  it('adds a page in place, and the keyboard goes on at the first new card', () => {
    show('/projects?chip=project', 8)
    vi.spyOn(by('projects-list'), 'getBoundingClientRect').mockReturnValue({ top: -900 } as DOMRect)
    tap('projects-more')
    expect(router.replace.mock.calls).toEqual([['/projects?chip=project&page=2', { scroll: false }]])
    expect(router.push).not.toHaveBeenCalled()
    expect(textOf(document.activeElement)).toBe('Работа 4')
    expect(Element.prototype.scrollIntoView).not.toHaveBeenCalled()
    tap('projects-more')
    expect(textOf(document.activeElement)).toBe('Работа 7')
    expect(maybe('projects-more')).toBeNull()
    expect(screen.getByText(ru.ui.end)).not.toBeNull()
  })

  it('«Мои» as a table: the keyboard goes on at the first new row', () => {
    show('/projects?chip=mine', 8)
    tap('projects-more')
    expect(textOf(document.activeElement)).toBe('Строка 4')
  })

  it('ends at the last page that an address may ask for', () => {
    show(`/projects?page=${PAGES_MAX}`, PAGE * PAGES_MAX + 1)
    expect(maybe('projects-more')).toBeNull()
    expect(screen.queryByText(ru.ui.end)).toBeNull() // there is more, only not here
  })
})

describe('«Ничего не нашлось»', () => {
  it.each([
    ['/projects?chip=research&subject=physics', '/projects'],
    ['/projects?chip=mine&subject=physics', '/projects?chip=mine'],
  ])('the reset leads from %s to %s and gives the focus to the list', (from, to) => {
    show(from, 0)
    tap('projects-reset')
    expect(steps()).toEqual([to])
    expect(document.activeElement).toBe(by('projects-list'))
  })
})

describe('where a work and a team begin', () => {
  const inPage = (ui: React.ReactElement) =>
    renderWithIntl(
      <ToastProvider>
        {ui}
        <Toaster />
      </ToastProvider>,
    )
  const asksForTheSchool = async (id: string) => {
    tap(id)
    const sheet = document.querySelector('dialog[open]')
    expect(textOf(sheet)).toContain(ru.home.title.confirmSchool)
  }

  it('«+» leads to the builder and is the ink button, unless the list has it', () => {
    const { unmount } = inPage(<NewWork limited={false} soft={false} />)
    expect([by('projects-new').getAttribute('href'), by('projects-new').dataset.variant]).toEqual([
      '/projects/new',
      'ink',
    ])
    expect(textOf(by('projects-new'))).toBe(ru.projects.new) // for screen readers also where only «+» is seen
    unmount()
    inPage(<NewWork limited={false} soft />)
    expect(by('projects-new').dataset.variant).toBe('soft')
  })

  it('«Мои» before the first work leads there too', () => {
    inPage(<NoWorksYet limited={false} />)
    expect(textOf(by('projects-mine-empty'))).toContain(ru.projects.empty)
    expect(by('projects-new-empty').getAttribute('href')).toBe('/projects/new')
  })

  it.each([
    ['projects-new', <NewWork key="a" limited soft={false} />],
    ['projects-new-empty', <NoWorksYet key="b" limited />],
    ['teamcall-open', <OpenTeamCall key="c" limited works={[]} />],
    ['confirm-school-open', <SchoolCard key="d" declined={false} />],
  ])('%s: a student whom no school has confirmed is asked for its code', async (id, ui) => {
    inPage(ui)
    await asksForTheSchool(id)
  })

  it('a school that has said no gets its own words', () => {
    inPage(<SchoolCard declined />)
    expect(textOf(by('confirm-school-card'))).toContain(ru.home.declinedTitle)
    expect(textOf(by('confirm-school-card'))).not.toContain(ru.projects.verifyBody)
  })

  it('a call starts without a work or for one of mine (P4-S9)', async () => {
    inPage(<OpenTeamCall limited={false} works={[{ id: 'w-1', title: 'Умная теплица' }]} />)
    tap('teamcall-open')
    expect(by('teamcall-sheet').hasAttribute('open')).toBe(true)
    expect(by('teamcall-sheet').contains(by('teamcall-work'))).toBe(true)
    fireEvent.click(within(by('teamcall-sheet')).getByRole('button', { name: ru.ui.cancel }))
    await waitFor(() => expect(by('teamcall-sheet').hasAttribute('open')).toBe(false))
  })

  it('without a single team the button stands in the empty state', () => {
    inPage(<OpenTeamCall limited={false} works={[]} empty />)
    expect(textOf(by('teams-empty'))).toContain(ru.teams.empty)
    expect([by('teamcall-open').dataset.variant, by('teams-empty').contains(by('teamcall-open'))]).toEqual([
      'ink',
      true,
    ])
  })
})

describe('useKeepPlace', () => {
  const List = ({ address }: { address: string }) => {
    useKeepPlace(address)
    return null
  }
  let y = 0
  const scrollTo = vi.fn()
  const openWork = (address: string) => {
    const { unmount } = render(<List address={address} />)
    y = 1500
    window.dispatchEvent(new Event('scroll'))
    unmount()
    y = 0
    window.history.pushState(null, '', '/projects/w-1')
  }
  const pop = (to: string) => {
    window.history.replaceState(null, '', to)
    window.dispatchEvent(new PopStateEvent('popstate'))
  }
  beforeEach(() => {
    y = 0
    scrollTo.mockClear()
    vi.spyOn(window, 'scrollY', 'get').mockImplementation(() => y)
    vi.stubGlobal('scrollTo', scrollTo)
  })
  afterEach(() => vi.unstubAllGlobals())

  it('Back from a work finds the same place in the same list', () => {
    openWork('/projects?page=2')
    pop('/projects?page=2')
    render(<List address="/projects?page=2" />)
    expect(scrollTo.mock.calls).toEqual([[0, 1500]])
  })

  it('a tap on the tab, and Back to another list, start at the top', () => {
    openWork('/projects?page=2')
    render(<List address="/projects?page=2" />).unmount()
    openWork('/projects?page=2')
    pop('/projects?chip=mine')
    render(<List address="/projects?chip=mine" />)
    expect(scrollTo).not.toHaveBeenCalled()
  })
})
