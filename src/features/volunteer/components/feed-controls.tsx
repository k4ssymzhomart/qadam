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
  useState,
  useTransition,
  type ReactNode,
} from 'react'
import { useOnline } from '@/components/pwa/use-online'
import { Button } from '@/components/ui/button'
import { FilterBar } from '@/components/ui/filter-bar'
import { FilterSheet } from '@/components/ui/filter-sheet'
import { SearchField } from '@/components/ui/search-field'
import { SegmentedControl } from '@/components/ui/segmented-control'
import { Spinner } from '@/components/ui/spinner'
import { useToast } from '@/components/ui/toast'
import { cn } from '@/lib/cn'
import { useSheet, type SheetState } from '@/lib/use-sheet'
import { countInitiatives } from '../actions'
import {
  countActiveFilters,
  FEED_PAGE,
  isChipOn,
  sanitizeSearch,
  serializeFeedFilters,
  toggleChip,
  type FeedChip,
  type FeedFilters,
} from '../feed-filters'
import {
  activeSheetFilters,
  clearSheet,
  feedAddress,
  isFiltered,
  normalizeFilters,
  type SheetFilter,
} from '../sheet-filters'
import { FilterFields } from './filter-fields'
import { useKeepPlace } from './use-keep-place'

/** docs/02 §7.6: the search, and the count in the sheet */
const DEBOUNCE = 250

type Go = (next: FeedFilters, options?: { replace?: boolean; stay?: boolean }) => void
const FeedContext = createContext<{ filters: FeedFilters; go: Go; pending: boolean } | null>(null)
/** The filters on screen and the way to other ones, for what the server put inside `FeedControls`. */
export function useFeed() {
  const feed = useContext(FeedContext)
  if (!feed) throw new Error('useFeed outside FeedControls')
  return feed
}

type FeedControlsProps = {
  /** As the page read them from its address */
  filters: FeedFilters
  /** Matching actions, also those not shown yet; null in «Мои» */
  total: number | null
  /** The chosen days in the reader's language */
  dates: { from?: string; to?: string }
  children: ReactNode
}

/**
 * Segments, search and filters of `/volunteer` [F2.1]. The address holds every choice, so Back, a reload and a shared
 * link give the same list. The chips answer at once; the list stays, dimmed, until the next one is here.
 */
export function FeedControls({ filters, total, dates, children }: FeedControlsProps) {
  const t = useTranslations('volunteer')
  const tUi = useTranslations('ui')
  const tNav = useTranslations('nav')
  const router = useRouter()
  const toast = useToast()
  const online = useOnline()
  const panelId = useId()
  const [pending, start] = useTransition()
  const [shown, show] = useOptimistic(filters)
  const sheet = useSheet<FeedFilters>()

  const offline = useRef(0)
  const list = useRef<HTMLDivElement>(null)
  const toTop = useRef(false)
  const go: Go = (wanted, { replace = false, stay = false } = {}) => {
    const next = normalizeFilters(wanted)
    const address = feedAddress(next)
    if (address === feedAddress(shown)) return
    toast.dismiss(offline.current)
    if (!online) {
      offline.current = toast.show({ message: tUi('offlineAction') })
      return
    }
    toTop.current = !stay
    start(() => {
      show(next)
      router[replace ? 'replace' : 'push'](address, { scroll: false })
    })
  }

  // Another list begins at its first card, also for somebody who tapped a chip of the sticky bar far below
  const address = feedAddress(filters)
  useKeepPlace(address)
  useEffect(() => {
    if (!toTop.current) return
    toTop.current = false
    if (list.current && list.current.getBoundingClientRect().top < 0) list.current.scrollIntoView()
  }, [address])

  // The field keeps what is being typed: the address only has the tidied text, and later. It takes the text of the
  // address when that changed by itself (Back, a link).
  const [text, setText] = useState(filters.q)
  const [asked, setAsked] = useState(filters.q)
  const [seen, setSeen] = useState(filters.q)
  if (seen !== filters.q) {
    setSeen(filters.q)
    if (filters.q !== asked) {
      setAsked(filters.q)
      setText(filters.q)
    }
  }
  const search = (typed: string) => {
    const q = sanitizeSearch(typed)
    if (q === shown.q) return
    if (online) setAsked(q)
    go({ ...shown, q, n: FEED_PAGE }, { replace: true })
  }
  const searchLater = useEffectEvent(search)
  useEffect(() => {
    const timer = setTimeout(() => searchLater(text), text ? DEBOUNCE : 0)
    return () => clearTimeout(timer)
  }, [text, online])

  const change = (next: FeedFilters) =>
    // The days of one range are one choice for Back
    go(next, { replace: shown.when === 'range' && next.when === 'range' })
  const chip = (key: FeedChip, label: string) => ({
    key,
    label,
    selected: isChipOn(shown, key),
    onToggle: () => change(toggleChip(shown, key)),
    testId: `volunteer-chip-${key}`,
  })
  const nameOf = useSheetFilterName(filters, dates)
  const active = activeSheetFilters(shown).flatMap(({ key, without, ...filter }) => {
    const label = nameOf(filter)
    return label ? [{ key, label, onRemove: () => change(without) }] : []
  })
  const activeCount = countActiveFilters(shown)
  // A school without a single action has nothing to search in
  const tools = total !== null && (total > 0 || isFiltered(filters))

  return (
    <FeedContext value={{ filters: shown, go, pending }}>
      <div className="flex flex-col gap-3 px-page pt-1 pb-1.5 max-[359px]:px-page-sm md:flex-row md:items-center lg:gap-6 lg:px-0 lg:pt-3 lg:pb-6">
        <SegmentedControl
          semantics="tabs"
          aria-label={tNav('volunteer')}
          options={[
            { value: 'all', label: t('segment.all'), testId: 'volunteer-segment-all' },
            { value: 'mine', label: t('segment.mine'), testId: 'volunteer-segment-mine' },
          ]}
          value={shown.seg}
          onChange={(seg) => go({ ...shown, seg: seg === 'mine' ? 'mine' : 'all', n: FEED_PAGE })}
          panelId={panelId}
          className="md:w-70 md:shrink-0 lg:bg-white"
        />
        {tools && (
          <SearchField
            value={text}
            onChange={setText}
            onSubmit={search}
            name="q" // Enter before React runs sends the form itself: the address of this page
            placeholder={t('feed.search')}
            aria-label={t('feed.search')}
            resultCount={!pending && isFiltered(filters) ? total : undefined}
            trailing={pending && <Spinner size={20} className="mr-3" />}
            className="md:flex-1 lg:[&>div]:bg-white"
            data-testid="volunteer-search"
          />
        )}
      </div>
      {tools && (
        <FilterBar
          legend={t('feed.quickFilters')}
          onOpenFilters={() => sheet.show(shown)}
          activeCount={activeCount}
          active={active}
          toggles={[
            chip('week', t('thisWeek')),
            chip('offline', t('format.offline')),
            chip('online', t('format.online')),
            chip('spots', t('hasPlaces')),
          ]}
          triggerTestId="volunteer-filter-trigger"
          className="lg:hidden"
        />
      )}
      <div className="px-page pb-10 max-[359px]:px-page-sm lg:flex lg:items-start lg:gap-6 lg:px-0">
        {tools && (
          <aside
            aria-label={t('filters')}
            className="hidden rounded-card bg-white p-6 lg:sticky lg:top-6 lg:flex lg:max-h-[calc(100dvh-3rem)] lg:w-70 lg:shrink-0 lg:flex-col lg:gap-7 lg:overflow-y-auto"
            data-testid="volunteer-filter-column"
          >
            <div className="-my-2 flex min-h-11 items-center justify-between gap-2">
              <h2 className="text-heading">{t('filters')}</h2>
              {activeCount > 0 && (
                <Button
                  variant="ghost"
                  onClick={() => {
                    list.current?.focus({ preventScroll: true }) // this button is about to go
                    go(clearSheet(shown))
                  }}
                  className="-mr-4"
                >
                  {t('feed.reset')}
                </Button>
              )}
            </div>
            <FilterFields narrow value={shown} onChange={change} />
          </aside>
        )}
        <div
          ref={list}
          role="tabpanel"
          id={panelId}
          tabIndex={-1}
          aria-labelledby={`${panelId}-tab-${shown.seg}`}
          aria-busy={pending || undefined}
          className={cn(
            'min-w-0 flex-1 scroll-mt-28 transition-opacity duration-(--dur-fast) focus:outline-hidden md:scroll-mt-16',
            pending && 'opacity-60',
          )}
          data-testid="volunteer-feed"
        >
          {children}
        </div>
      </div>
      {sheet.value && total !== null && (
        <FeedFilterSheet
          sheet={sheet.sheet}
          value={sheet.value}
          onChange={sheet.change}
          known={{ query: queryOf(filters), count: total }}
          onShow={() => {
            sheet.close()
            change(sheet.value!)
          }}
        />
      )}
    </FeedContext>
  )
}

/** What the count depends on: not on how many cards are on the page */
const queryOf = (filters: FeedFilters) =>
  serializeFeedFilters({ ...normalizeFilters(filters), n: FEED_PAGE }).toString()

type FeedFilterSheetProps = {
  sheet: SheetState
  value: FeedFilters
  onChange: (next: FeedFilters) => void
  /** The count the page already has */
  known: { query: string; count: number }
  onShow: () => void
}

/** The sheet's own choice, with «Показать {n}» counted while it changes. Nothing happens to the page before that tap. */
function FeedFilterSheet({ sheet, value, onChange, known, onShow }: FeedFilterSheetProps) {
  const t = useTranslations('volunteer')
  const query = queryOf(value)
  const [counted, setCounted] = useState(known)
  const [resets, setResets] = useState(0)

  // Only the last choice counts: a late answer about an earlier one is dropped
  const asked = useRef(query)
  const count = useEffectEvent(async () => {
    asked.current = query
    if (counted.query === query) return
    const result = await countInitiatives({ query }).catch(() => null)
    if (result?.ok && asked.current === query) setCounted({ query, count: result.data.count })
  })
  useEffect(() => {
    const timer = setTimeout(() => void count(), DEBOUNCE)
    return () => clearTimeout(timer)
  }, [query])

  return (
    <FilterSheet
      {...sheet}
      count={counted.query === query ? counted.count : null}
      labels={{ reset: t('feed.reset'), show: (n) => t('feed.show', { n }) }}
      onReset={() => {
        onChange(clearSheet(value))
        setResets(resets + 1) // also a range without days
      }}
      onShow={onShow}
      resetTestId="volunteer-filter-reset"
      showTestId="volunteer-filter-show"
      data-testid="volunteer-filter-sheet"
    >
      <FilterFields key={resets} value={value} onChange={onChange} />
    </FilterSheet>
  )
}

/** The words on the chip of a sheet filter; null while the server has not named the days yet. */
function useSheetFilterName(filters: FeedFilters, dates: FeedControlsProps['dates']) {
  const t = useTranslations('volunteer')
  const tCategory = useTranslations('categories')
  return (filter: SheetFilter): string | null => {
    switch (filter.kind) {
      case 'when':
        if (filter.value === 'today') return t('feed.today')
        if (filter.value === 'month') return t('feed.thisMonth')
        if (filters.when !== 'range') return t('feed.pickDates')
        if (dates.from && dates.to) return dates.from === dates.to ? dates.from : `${dates.from} – ${dates.to}`
        return dates.from ? t('feed.sinceDate', { date: dates.from }) : t('feed.untilDate', { date: dates.to! })
      case 'format':
        return t('format.hybrid')
      case 'spots':
        return t('feed.spots10Chip')
      case 'organiser':
        return { teachers: t('feed.teachers'), school: t('feed.school'), students: t('feed.students') }[filter.value]
      case 'category':
        return tCategory(filter.value)
    }
  }
}
