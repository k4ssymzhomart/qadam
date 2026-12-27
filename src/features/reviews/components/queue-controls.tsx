'use client'
import { useRouter } from 'next/navigation'
import { useTranslations } from 'next-intl'
import {
  createContext,
  useContext,
  useEffect,
  useId,
  useOptimistic,
  useRef,
  useTransition,
  type MouseEvent,
  type ReactNode,
} from 'react'
import { useOnline } from '@/components/pwa/use-online'
import { MasterDetail } from '@/components/shell/master-detail'
import { Button } from '@/components/ui/button'
import { Chip } from '@/components/ui/chip'
import { ChipGroup } from '@/components/ui/chip-group'
import { EmptyState } from '@/components/ui/empty-state'
import { FilterGroup } from '@/components/ui/filter-sheet'
import { Menu } from '@/components/ui/menu'
import { SegmentedControl } from '@/components/ui/segmented-control'
import { useToast } from '@/components/ui/toast'
import { useKeepPlace } from '@/features/works/components/use-keep-place'
import { cn } from '@/lib/cn'
import { isNarrowed, reviewQueueHref } from '../queue-filters'
import type { ReviewQueue, ReviewQueueState, ReviewSegment } from '../types'
import { useQueueFilters, type QueueFilter } from './queue-filter-fields'

type Go = (next: ReviewQueueState) => void
const QueueContext = createContext<{ state: ReviewQueueState; go: Go } | null>(null)

const WITHOUT_FILTERS = { type: null, subject: null, grade: null, round: null } as const

type QueueControlsProps = Pick<ReviewQueue, 'counts' | 'subjects' | 'grades'> & {
  /** As the page read it from its address */
  state: ReviewQueueState
  /** How many rows the filters have left, said aloud */
  found: number
  children: ReactNode
}

/**
 * The segments and the filters of `/teacher/reviews` (P5 §6.2.2) [F3.4]. The address holds every choice, so Back, a reload
 * and a shared link give the same list. The controls answer at once; the list stays, dimmed, until the next one is here.
 */
export function QueueControls({ state, counts, subjects, grades, found, children }: QueueControlsProps) {
  const t = useTranslations('teacher.review')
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
  const go: Go = (next) => {
    const address = reviewQueueHref(next)
    if (address === reviewQueueHref(shown)) return
    toast.dismiss(offline.current)
    if (!online) {
      offline.current = toast.show({ message: tUi('offlineAction') })
      return
    }
    toTop.current = true
    start(() => {
      show(next)
      router.push(address, { scroll: false })
    })
  }

  // Another list begins at its first row, also for somebody who had scrolled far down
  const address = reviewQueueHref(state)
  useKeepPlace(address)
  useEffect(() => {
    if (!toTop.current) return
    toTop.current = false
    if (list.current && list.current.getBoundingClientRect().top < 0) list.current.scrollIntoView()
  }, [address])

  const filters = useQueueFilters({ state: shown, subjects, grades, go })
  // An empty school has nothing to narrow
  const tools = counts[state.seg] > 0 || isNarrowed(shown)
  const segment = (value: ReviewSegment, label: string) => ({
    value,
    label,
    count: counts[value],
    testId: `review-queue-seg-${value}`,
  })

  return (
    <QueueContext value={{ state: shown, go }}>
      <MasterDetail
        filters={
          tools && (
            <FilterColumn
              filters={filters}
              onReset={
                isNarrowed(shown)
                  ? () => {
                      list.current?.focus({ preventScroll: true }) // the button is about to go
                      go({ ...shown, ...WITHOUT_FILTERS })
                    }
                  : undefined
              }
            />
          )
        }
      >
        <div className="px-page pt-1 pb-1.5 max-[359px]:px-page-sm lg:px-0 lg:pt-0 lg:pb-6">
          <SegmentedControl
            semantics="tabs"
            aria-label={t('title')}
            options={[
              segment('waiting', t('seg.waiting')),
              segment('mine', t('seg.mine')),
              segment('done', t('seg.done')),
            ]}
            value={shown.seg}
            onChange={(seg) => go({ ...shown, seg: seg as ReviewSegment })}
            panelId={panelId}
            className="md:w-105 lg:bg-white"
          />
        </div>
        {tools && <FilterChips filters={filters} />}
        <p role="status" className="sr-only">
          {!pending && isNarrowed(state) && tUi('found', { n: found })}
        </p>
        <div
          ref={list}
          role="tabpanel"
          id={panelId}
          tabIndex={-1}
          aria-labelledby={`${panelId}-tab-${shown.seg}`}
          aria-busy={pending || undefined}
          className={cn(
            'scroll-mt-16 px-page pt-1.5 pb-10 transition-opacity duration-(--dur-fast) focus:outline-hidden max-[359px]:px-page-sm lg:px-0 lg:py-0',
            pending && 'opacity-60',
          )}
          data-testid="review-queue-list"
        >
          {children}
        </div>
      </MasterDetail>
    </QueueContext>
  )
}

/**
 * On phones and tablets a chip for every filter, which opens its values. From 768 px that is a popover, so the row, which
 * fits there, must not cut it off.
 */
function FilterChips({ filters }: { filters: QueueFilter[] }) {
  const t = useTranslations('volunteer')
  return (
    <ChipGroup
      selection="none"
      layout="scroll"
      legend={t('filters')}
      className="md:[&>div]:overflow-visible md:[&>div]:mask-none lg:hidden"
    >
      {filters.map(({ key, legend, options, choose }) => {
        const chosen = options.find((option) => option.chosen && option.value !== null)
        return (
          <Menu
            key={key}
            label={legend}
            align="start"
            items={options.map(({ value, label, chosen }) => ({
              key: String(value),
              label,
              selected: chosen,
              onSelect: () => choose(value),
              testId: `review-queue-filter-${key}-${value ?? 'all'}`,
            }))}
            trigger={(props) => (
              <Chip
                {...props}
                as="picker"
                label={chosen?.label ?? legend}
                aria-label={chosen && `${legend}: ${chosen.label}`}
                selected={chosen !== undefined}
                data-testid={`review-queue-filter-${key}`}
              />
            )}
          />
        )
      })}
    </ChipGroup>
  )
}

/** From 1200 px all values stand beside the table (docs/02 §6.8). */
function FilterColumn({ filters, onReset }: { filters: QueueFilter[]; onReset?: () => void }) {
  const t = useTranslations('volunteer')
  return (
    <section
      aria-label={t('filters')}
      className="flex max-h-[calc(100dvh-3rem)] flex-col gap-7 overflow-y-auto rounded-card bg-white p-6"
      data-testid="review-queue-filters"
    >
      <div className="-my-2 flex min-h-11 flex-wrap items-center justify-between gap-2">
        <h2 className="text-heading">{t('filters')}</h2>
        {onReset && (
          <Button variant="ghost" onClick={onReset} className="-mr-4">
            {t('feed.reset')}
          </Button>
        )}
      </div>
      {filters.map(({ key, legend, options, choose }) => (
        <FilterGroup key={key} legend={legend} selection="single">
          {options.map(({ value, label, chosen }) => (
            <Chip
              key={String(value)}
              as="radio"
              name={`queue-${key}`}
              value={String(value)}
              label={label}
              checked={chosen}
              onChange={() => choose(value)}
              data-testid={`review-queue-pick-${key}-${value ?? 'all'}`}
            />
          ))}
        </FilterGroup>
      ))}
    </section>
  )
}

/** Nothing fits the filters (docs/02 §7.33 row 3): the way back to the whole segment. */
export function NothingFound() {
  const t = useTranslations('teacher.review')
  const tUi = useTranslations('ui')
  const tFeed = useTranslations('volunteer')
  const queue = useContext(QueueContext)
  if (!queue) throw new Error('NothingFound outside QueueControls')
  const { state, go } = queue
  const reset = {
    children: tFeed('resetFilters'),
    onClick: ({ currentTarget }: MouseEvent<HTMLElement>) => {
      currentTarget.closest<HTMLElement>('[role="tabpanel"]')?.focus({ preventScroll: true }) // this button is about to go
      go({ ...state, ...WITHOUT_FILTERS })
    },
    'data-testid': 'review-queue-reset',
  }
  return (
    <EmptyState
      size="section"
      art="search-speech"
      title={tUi('nothingFound')}
      body={t('filteredEmptyBody')}
      action={reset}
      className="pt-6 lg:pt-0"
      data-testid="review-queue-nothing-found"
    />
  )
}
