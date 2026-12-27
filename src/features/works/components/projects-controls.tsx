'use client'
import { useRouter } from 'next/navigation'
import { useTranslations } from 'next-intl'
import {
  createContext,
  useContext,
  useEffect,
  useEffectEvent,
  useId,
  useOptimistic,
  useRef,
  useTransition,
  type MouseEvent,
  type ReactNode,
} from 'react'
import { useOnline } from '@/components/pwa/use-online'
import { Button } from '@/components/ui/button'
import { Chip } from '@/components/ui/chip'
import { ChipGroup } from '@/components/ui/chip-group'
import { EmptyState } from '@/components/ui/empty-state'
import { SegmentedControl } from '@/components/ui/segmented-control'
import { useToast } from '@/components/ui/toast'
import { WORK_SUBJECTS } from '@/config/subjects'
import { cn } from '@/lib/cn'
import { PAGES_MAX, projectsHref, type ProjectsState } from '../feed-state'
import { useKeepPlace } from './use-keep-place'

type Go = (next: ProjectsState, options?: { replace?: boolean; stay?: boolean }) => void
const ProjectsContext = createContext<{ state: ProjectsState; go: Go; pending: boolean } | null>(null)
/** What is on the screen and the way to something else, for what the server put inside `ProjectsControls`. */
function useProjects() {
  const projects = useContext(ProjectsContext)
  if (!projects) throw new Error('useProjects outside ProjectsControls')
  return projects
}

/** On the mist page of the desktop, what is mist on a phone is white */
export const ON_MIST = 'lg:bg-white lg:hover:bg-lilac lg:active:bg-lilac'

// «Хакатоны» has an address of its own, so the pressed tab leaves with the old page. The new one gives the keyboard its tab.
let crossed: ProjectsState['seg'] | null = null

/** The state of the works list with one thing changed; a new list starts at its first page. */
const works = (state: ProjectsState, change: Partial<ProjectsState>): ProjectsState => ({
  ...state,
  seg: 'works',
  page: 1,
  ...change,
})

type ProjectsControlsProps = {
  state: ProjectsState
  /** How many works the chips have found, said aloud; null beside the works */
  found: { shown: number; more: boolean } | null
  children: ReactNode
}

/**
 * Segments and chips of `/projects` and `/hackathons` (P4 §6). The address holds every choice, so Back, a reload and a
 * shared link give the same list. The controls answer at once; the list stays, dimmed, until the next one is here.
 */
export function ProjectsControls({ state, found, children }: ProjectsControlsProps) {
  const t = useTranslations('projects')
  const tExplore = useTranslations('explore')
  const tNav = useTranslations('nav')
  const tUi = useTranslations('ui')
  const router = useRouter()
  const toast = useToast()
  const online = useOnline()
  const panelId = useId()
  const [pending, start] = useTransition()
  const [shown, show] = useOptimistic(state)

  const offline = useRef(0)
  const list = useRef<HTMLDivElement>(null)
  const toTop = useRef(false)
  const go: Go = (next, { replace = false, stay = false } = {}) => {
    const address = projectsHref(next)
    if (address === projectsHref(shown)) return
    toast.dismiss(offline.current)
    if (!online) {
      offline.current = toast.show({ message: tUi('offlineAction') })
      return
    }
    toTop.current = !stay
    crossed = (next.seg === 'hackathons') === (state.seg === 'hackathons') ? null : next.seg
    start(() => {
      show(next)
      router[replace ? 'replace' : 'push'](address, { scroll: false })
    })
  }

  // Another list begins at its first card, also for somebody who had scrolled far down
  const address = projectsHref(state)
  useKeepPlace(address)
  useEffect(() => {
    if (!toTop.current) return
    toTop.current = false
    if (list.current && list.current.getBoundingClientRect().top < 0) list.current.scrollIntoView()
  }, [address])

  const seg = useEffectEvent(() => state.seg)
  useEffect(() => {
    const here = crossed === seg()
    crossed = null
    if (here) document.getElementById(`${panelId}-tab-${seg()}`)?.focus({ preventScroll: true })
  }, [panelId])

  return (
    <ProjectsContext value={{ state: shown, go, pending }}>
      <div className="px-page pt-1 pb-1.5 max-[359px]:px-page-sm lg:px-0 lg:pt-3">
        <SegmentedControl
          semantics="tabs"
          aria-label={tNav('projects')}
          options={[
            { value: 'works', label: t('segment.works'), testId: 'projects-segment-works' },
            { value: 'teams', label: t('segment.teams'), testId: 'projects-segment-teams' },
            { value: 'hackathons', label: t('segment.hackathons'), testId: 'projects-segment-hackathons' },
          ]}
          value={shown.seg}
          onChange={(seg) => go({ seg: seg as ProjectsState['seg'], chip: 'all', subject: null, page: 1 })}
          panelId={panelId}
          className="md:w-90 lg:bg-white"
        />
      </div>
      {shown.seg === 'works' && <WorkChips />}
      <p role="status" className="sr-only">
        {!pending &&
          found &&
          (found.more ? tExplore('foundMore', { n: found.shown }) : tUi('found', { n: found.shown }))}
      </p>
      <div className="px-page pt-1.5 pb-10 max-[359px]:px-page-sm lg:px-0 lg:pt-4">
        <div
          ref={list}
          role="tabpanel"
          id={panelId}
          tabIndex={-1}
          aria-labelledby={`${panelId}-tab-${shown.seg}`}
          aria-busy={pending || undefined}
          className={cn(
            'scroll-mt-16 transition-opacity duration-(--dur-fast) focus:outline-hidden',
            pending && 'opacity-60',
          )}
          data-testid="projects-list"
        >
          {children}
        </div>
      </div>
    </ProjectsContext>
  )
}

/** Все · Мои · Проекты · Ресерчи, then the subjects (docs/02 §7.9). «Все» is the list without any filter. */
function WorkChips() {
  const t = useTranslations('projects')
  const tFeed = useTranslations('volunteer.feed')
  const tSubject = useTranslations('common.subjects')
  const { state, go } = useProjects()
  const root = useRef<HTMLDivElement>(null)

  // `ChipGroup` brings the first chosen chip into sight. A subject from the address may lie past the edge behind it: the
  // row then moves to the first chip that leaves room for it, because between two chips it would snap back.
  useEffect(() => {
    const chip = root.current?.querySelector('[aria-pressed="true"]')
    const row = chip?.parentElement
    if (!chip || !row) return
    const edge = parseFloat(getComputedStyle(row).scrollPaddingRight) || 0
    const { left, right } = row.getBoundingClientRect()
    const past = chip.getBoundingClientRect().right - (right - edge)
    if (past <= 0) return
    const steps = [...row.children].map((one) => one.getBoundingClientRect().left - (left + edge))
    row.scrollLeft += steps.find((step) => step >= past) ?? past
  }, [])

  const types = [
    { chip: 'all', label: t('chip.all') },
    { chip: 'mine', label: t('chip.mine') },
    { chip: 'project', label: t('chip.project') },
    { chip: 'research', label: t('chip.research') },
  ] as const
  return (
    <div ref={root} className="lg:pt-1.5">
      <ChipGroup
        selection="none"
        layout="scroll"
        legend={tFeed('quickFilters')}
        className="lg:[&>div]:flex-wrap lg:[&>div]:mask-none lg:[&>div]:px-0"
        data-testid="projects-chips"
      >
        {types.map(({ chip, label }) => {
          const next = works(state, { chip, ...(chip === 'all' && { subject: null }) })
          const selected = state.chip === chip && (chip !== 'all' || !state.subject)
          return (
            <Chip
              key={chip}
              as="link"
              label={label}
              selected={selected}
              href={projectsHref(next)}
              prefetch={false} // `go` keeps the list on the screen until the next one is here
              onNavigate={(event) => {
                event.preventDefault()
                go(next)
              }}
              className={selected ? undefined : ON_MIST}
              data-testid={`projects-chip-${chip}`}
            />
          )
        })}
        {WORK_SUBJECTS.map((subject) => {
          const selected = state.subject === subject
          return (
            <Chip
              key={subject}
              label={tSubject(subject)}
              selected={selected}
              onClick={() => go(works(state, { subject: selected ? null : subject }))}
              // With large text the longest subject is wider than a phone and takes two lines
              className={cn('max-w-full whitespace-normal!', !selected && ON_MIST)}
              data-testid={`projects-subject-${subject}`}
            />
          )
        })}
      </ChipGroup>
    </div>
  )
}

/** «Показать ещё» (P4-S8). The page stays where it is, and the keyboard goes on at the first new card. */
export function ShowMoreWorks({ shown, more }: { shown: number; more: boolean }) {
  const t = useTranslations('projects')
  const tUi = useTranslations('ui')
  const { state, go, pending } = useProjects()
  const root = useRef<HTMLDivElement>(null)
  const before = useRef<number | null>(null)
  useEffect(() => {
    const first = before.current
    before.current = null
    if (first === null || shown <= first) return
    const panel = root.current?.closest('[role="tabpanel"]')
    panel?.querySelectorAll<HTMLElement>('article h2 a')[first]?.focus({ preventScroll: true })
    // «Мои» from 1200 px: the cards are hidden and take no focus. The table scrolls in its card, up to the new row
    panel?.querySelectorAll<HTMLElement>('tbody th a')[first]?.focus()
  }, [shown])

  return (
    <div ref={root} className="mt-6 flex justify-center">
      {!more ? (
        <p className="text-small text-muted">{tUi('end')}</p>
      ) : (
        state.page < PAGES_MAX && (
          <Button
            variant="soft"
            size="md"
            loading={pending}
            onClick={() => {
              before.current = shown
              go({ ...state, page: state.page + 1 }, { replace: true, stay: true })
            }}
            className={ON_MIST}
            data-testid="projects-more"
          >
            {t('more')}
          </Button>
        )
      )}
    </div>
  )
}

/** Nothing fits the chips (docs/02 §7.33 row 3). «Мои» stays «Мои»: only the subject goes. */
export function NoWorksFound() {
  const t = useTranslations('volunteer')
  const { state, go } = useProjects()
  const reset = {
    children: t('resetFilters'),
    onClick: ({ currentTarget }: MouseEvent<HTMLElement>) => {
      currentTarget.closest<HTMLElement>('[role="tabpanel"]')?.focus({ preventScroll: true }) // this button is about to go
      go(works(state, { chip: state.chip === 'mine' ? 'mine' : 'all', subject: null }))
    },
    className: ON_MIST,
    'data-testid': 'projects-reset',
  }
  return (
    <EmptyState
      size="section"
      art="search-speech"
      title={t('emptyFiltered')}
      body={t('emptyFilteredBody')}
      action={reset}
      className="pt-6"
      data-testid="projects-nothing-found"
    />
  )
}
