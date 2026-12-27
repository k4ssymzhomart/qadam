'use client'
import { useRouter } from 'next/navigation'
import { useTranslations } from 'next-intl'
import {
  useEffect,
  useEffectEvent,
  useId,
  useOptimistic,
  useRef,
  useState,
  useSyncExternalStore,
  useTransition,
  type MouseEvent,
} from 'react'
import type { ShortlistAction } from '@/components/committee/shortlist-toggle'
import { isStandalone } from '@/components/pwa/install-store'
import { useOnline } from '@/components/pwa/use-online'
import { AppHeader } from '@/components/shell/app-header'
import { MasterDetail } from '@/components/shell/master-detail'
import { Chip } from '@/components/ui/chip'
import { EmptyState } from '@/components/ui/empty-state'
import { FilterBar } from '@/components/ui/filter-bar'
import { FilterSheet } from '@/components/ui/filter-sheet'
import { SearchField } from '@/components/ui/search-field'
import { SegmentedControl } from '@/components/ui/segmented-control'
import { Spinner } from '@/components/ui/spinner'
import { useToast } from '@/components/ui/toast'
import { VisuallyHidden } from '@/components/ui/visually-hidden'
import { trackClientEvent } from '@/features/analytics/actions'
import { bucket } from '@/features/analytics/buckets'
import { isSearchable, tidySearch } from '@/features/search/state'
import { cn } from '@/lib/cn'
import { useDesktop } from '@/lib/use-desktop'
import { useSheet, type SheetState } from '@/lib/use-sheet'
import { countCommitteeResults } from '../actions'
import {
  activeChoices,
  isFiltered,
  isQuickOn,
  nothingTyped,
  QUICK,
  toggleQuick,
  withoutFilters,
  withTyped,
} from '../choices'
import {
  COMMITTEE_PAGE,
  committeeHref,
  countFilters,
  emptyCommitteeQuery,
  normalizeCommitteeQuery,
  serializeCommitteeQuery,
} from '../filters'
import type { CommitteeQuery, StudentsPage } from '../types'
import { FilterColumn } from './filter-column'
import { FilterFields, type SchoolOption } from './filter-fields'
import { IntroNotice } from './intro-notice'
import { ON_MIST, StudentCards } from './student-cards'
import { StudentGlance } from './student-glance'
import { StudentTable } from './student-table'
import { useChoiceName } from './use-choice-name'
import { useStudents } from './use-students'

/** docs/02 §7.6: the search, and the count in the sheet */
const DEBOUNCE = 250
/** Analytics never hear how many exactly. */
const FOUND = [0, 1, 5, 10, 20]

type Go = (next: CommitteeQuery, options?: { replace?: boolean }) => void

type SearchScreenProps = {
  /** As the page read it from its address */
  query: CommitteeQuery
  page: StudentsPage
  /** The active schools; a single one is no filter */
  schools: SchoolOption[]
  star: ShortlistAction
}

/**
 * The students who are open to committees [F1.3] (docs/02 §7.21). The address holds the search and every filter, so Back, a
 * reload and a shared link give the same list. The chips answer at once; the list stays, dimmed, until the next one is here.
 */
export function SearchScreen({ query, page, schools, star }: SearchScreenProps) {
  const t = useTranslations('committee')
  const tUi = useTranslations('ui')
  const tFeed = useTranslations('volunteer.feed')
  const tCategory = useTranslations('categories')
  const tShort = useTranslations('search')
  const router = useRouter()
  const toast = useToast()
  const online = useOnline()
  const hintId = useId()
  const choiceName = useChoiceName(schools)
  const [pending, start] = useTransition()
  const [shown, show] = useOptimistic(query)
  const sheet = useSheet<CommitteeQuery>()
  const { items, next, selected, select, loading, more } = useStudents(page, query)

  const offline = useRef(0)
  const list = useRef<HTMLDivElement>(null)
  const toTop = useRef(false)
  const go: Go = (wanted, { replace = false } = {}) => {
    const address = committeeHref(normalizeCommitteeQuery(wanted))
    if (address === committeeHref(shown)) return
    toast.dismiss(offline.current)
    if (!online) {
      offline.current = toast.show({ message: tUi('offlineAction') })
      return
    }
    toTop.current = true
    start(() => {
      show(normalizeCommitteeQuery(wanted))
      router[replace ? 'replace' : 'push'](address, { scroll: false })
    })
  }
  const toPage = (number: number) => go({ ...shown, page: number })

  // Another list begins at its first student, also for somebody who tapped a chip of the sticky bar far below
  const address = committeeHref(query)
  useEffect(() => {
    if (!toTop.current) return
    toTop.current = false
    if (list.current && list.current.getBoundingClientRect().top < 0) list.current.scrollIntoView()
  }, [address])

  // The field keeps what is being typed: the address only has the tidied text, and later. It takes the text of the address
  // when that changed by itself (Back, a link).
  const [text, setText] = useState(query.q)
  const [asked, setAsked] = useState(query.q)
  const [seen, setSeen] = useState(query.q)
  if (seen !== query.q) {
    setSeen(query.q)
    if (query.q !== asked) {
      setAsked(query.q)
      setText(query.q)
    }
  }
  /** The text that turned out to be too short: said when somebody stops there, not after every first letter */
  const [short, setShort] = useState<string | null>(null)
  const search = (typed: string) => {
    const tidy = tidySearch(typed)
    const q = isSearchable(tidy) ? tidy : ''
    setShort(tidy && !q ? typed : null)
    if (q === shown.q) return
    if (online) setAsked(q)
    go({ ...shown, q, page: 1 }, { replace: true })
  }
  const searchLater = useEffectEvent(search)
  useEffect(() => {
    const timer = setTimeout(() => searchLater(text), text ? DEBOUNCE : 0)
    return () => clearTimeout(timer)
  }, [text, online])

  // One search, one event: `clicked` says whether somebody was worth opening.
  const made = useRef<{ filters_count: number; results_bucket: string } | null>(null)
  const count = (clicked: boolean) => {
    if (!made.current) return
    const props = { surface: 'committee', ...made.current, clicked }
    made.current = null
    void trackClientEvent('search_performed', props, isStandalone()).catch(() => {})
  }
  const question = committeeHref({ ...query, page: 1 })
  const begin = useEffectEvent(() => {
    if (!isFiltered(query)) return
    made.current = {
      filters_count: countFilters(query),
      results_bucket: bucket(page.offset + page.items.length, FOUND),
    }
  })
  const leave = useEffectEvent(() => count(false))
  useEffect(() => {
    begin()
    return () => leave()
  }, [question])
  const onOpen = (event: MouseEvent) => {
    if ((event.target as Element).closest('a')?.pathname.startsWith('/committee/students/')) count(true)
  }

  // The HTML holds the table and the cards, and CSS shows one of them; then only that one stays.
  const [view, setView] = useView()
  const wide = useDesktop(true)
  const narrow = !useDesktop(false)
  const table = view === 'table'
  const glance = wide && table ? selected : null

  const activeCount = countFilters(shown)
  const total = page.offset + items.length
  const found = next === null ? t('count', { n: total }) : t('countAtLeast', { n: total })
  const quickName = {
    ecology: tCategory('ecology'),
    senior: t('filter.gradeRange', { from: 10, to: 11 }),
    defended: t('filter.defendedProject'),
  }
  /** The keyboard goes on from the row whose details these were. */
  const closeGlance = (id: string) => {
    select(null)
    list.current?.querySelector<HTMLElement>(`tr[data-id="${id}"]`)?.focus({ preventScroll: true })
  }
  const focusList = () => list.current?.focus({ preventScroll: true }) // the button that asked for this is about to go
  const resetAll = {
    children: t('resetFilters'),
    onClick: () => {
      focusList()
      go(emptyCommitteeQuery)
    },
    className: ON_MIST,
    'data-testid': 'committee-reset',
  }

  return (
    <div className="lg:min-h-dvh lg:bg-mist" data-testid="committee-home">
      <AppHeader variant="root" onMist title={t('title')} />
      <div className="px-page pt-1 pb-1.5 max-[359px]:px-page-sm lg:px-page-lg lg:pt-3 lg:pb-6">
        <SearchField
          value={text}
          onChange={setText}
          onSubmit={search}
          name="q" // Enter before React runs sends the form itself: the address of this page
          placeholder={t('searchPlaceholder')}
          aria-label={t('searchPlaceholder')}
          aria-describedby={hintId}
          trailing={
            (pending || activeCount > 0) && (
              <>
                {[...serializeCommitteeQuery({ ...shown, q: '', page: 1 })].map(([name, value]) => (
                  <input key={`${name}:${value}`} type="hidden" name={name} value={value} />
                ))}
                {pending && <Spinner size={20} className="mr-3" />}
              </>
            )
          }
          className="lg:[&>div]:bg-white"
          data-testid="committee-search-input"
        />
        <p id={hintId} role="status" className="text-small text-muted">
          {short !== null && short === text && <span className="block pt-2">{tShort('minChars')}</span>}
        </p>
      </div>
      <FilterBar
        legend={tFeed('quickFilters')}
        onOpenFilters={() => sheet.show(shown)}
        activeCount={activeCount}
        active={activeChoices(shown).map(({ key, without, ...choice }) => ({
          key,
          label: choiceName(choice),
          onRemove: () => go(without),
        }))}
        toggles={QUICK.map((quick) => ({
          key: quick,
          label: quickName[quick],
          selected: isQuickOn(shown, quick),
          onToggle: () => go(toggleQuick(shown, quick)),
          testId: `filter-quick-${quick}`,
        }))}
        triggerTestId="filter-trigger"
        className="lg:hidden"
      />
      <MasterDetail
        className="lg:pt-0"
        filters={
          // An open sheet has the only fields on the page
          wide &&
          !sheet.value && (
            <FilterColumn
              value={shown}
              onChange={go}
              schools={schools}
              onReset={
                activeCount > 0
                  ? () => {
                      focusList()
                      go(withoutFilters(shown))
                    }
                  : undefined
              }
            />
          )
        }
        preview={
          glance && (
            <StudentGlance key={glance.id} student={glance} star={star} onClose={() => closeGlance(glance.id)} />
          )
        }
      >
        <div
          ref={list}
          tabIndex={-1}
          aria-busy={pending || undefined}
          onClickCapture={onOpen}
          className={cn(
            'scroll-mt-28 px-page pb-10 transition-opacity duration-(--dur-fast) focus:outline-hidden max-[359px]:px-page-sm md:scroll-mt-16 lg:scroll-mt-6 lg:px-0 lg:pb-0',
            pending && 'opacity-60',
          )}
          data-testid="committee-results"
        >
          <IntroNotice onRead={focusList} className="mt-1 mb-3 lg:mt-0 lg:mb-6" />
          <div
            className={cn(
              'flex flex-wrap items-center justify-between gap-x-4 gap-y-2 pb-2.5 lg:min-h-11 lg:pb-4',
              items.length === 0 && 'sr-only',
            )}
          >
            <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
              {glance && (
                <Chip
                  as="filterTrigger"
                  count={activeCount}
                  onClick={() => sheet.show(shown)}
                  className={cn('hidden lg:max-xl:inline-flex', activeCount === 0 && 'bg-white')}
                  data-testid="filter-trigger-desktop"
                />
              )}
              <p role="status" className="text-label font-normal text-muted" data-testid="committee-count">
                {found}
              </p>
            </div>
            {wide && items.length > 0 && (
              <SegmentedControl
                semantics="radio"
                size="sm"
                aria-label={t('view.label')}
                options={[
                  { value: 'table', label: t('view.table'), testId: 'committee-view-table' },
                  { value: 'cards', label: t('view.cards'), testId: 'committee-view-cards' },
                ]}
                value={view}
                onChange={(chosen) => setView(chosen === 'cards' ? 'cards' : 'table')}
                className="hidden w-60 bg-white lg:block"
              />
            )}
          </div>
          {items.length === 0 ? (
            isFiltered(query) ? (
              <EmptyState
                size="section"
                art="compass"
                title={t('filteredEmpty')}
                body={t('filteredEmptyBody')}
                action={resetAll}
                className="pt-6 lg:pt-0"
                data-testid="committee-nothing-found"
              />
            ) : (
              <EmptyState
                size="section"
                art="compass"
                title={t('empty')}
                body={t('emptyBody')}
                className="pt-6 lg:pt-0"
                data-testid="committee-empty"
              />
            )
          ) : (
            <>
              {wide && table && (
                <div className="hidden lg:block">
                  <StudentTable
                    students={items}
                    paging={{
                      from: page.offset + 1,
                      to: total,
                      prev: page.offset > 0 ? () => toPage(page.offset / COMMITTEE_PAGE) : null,
                      next: next !== null ? () => toPage(next / COMMITTEE_PAGE + 1) : null,
                    }}
                    selected={selected?.id ?? null}
                    onSelect={select}
                    star={star}
                  />
                </div>
              )}
              {(narrow || !table) && (
                <div className={cn(table && 'lg:hidden')}>
                  <StudentCards
                    students={items}
                    star={star}
                    loading={loading}
                    onMore={next !== null ? more : null}
                    onBefore={page.offset > 0 ? () => toPage(page.offset / COMMITTEE_PAGE) : null}
                  />
                </div>
              )}
            </>
          )}
          <VisuallyHidden role="status">{glance && `${t('glance')}: ${glance.name}`}</VisuallyHidden>
        </div>
      </MasterDetail>
      {sheet.value && (
        <SearchFilterSheet
          sheet={sheet.sheet}
          value={sheet.value}
          onChange={sheet.change}
          schools={schools}
          known={next === null ? { question, n: total, more: false } : null}
          onShow={(chosen) => {
            sheet.close()
            go(chosen)
          }}
        />
      )}
    </div>
  )
}

const VIEW = 'qadam:committee:view'
type View = 'table' | 'cards'
const never = () => () => {}

/** Table or cards from 1200 px on, kept on this device until somebody signs out */
function useView() {
  const [chosen, setChosen] = useState<View | null>(null)
  const stored = useSyncExternalStore<View>(never, readView, () => 'table')
  const choose = (view: View) => {
    setChosen(view)
    try {
      window.localStorage.setItem(VIEW, view)
    } catch {
      /* the browser blocks the storage: only until the page is left then */
    }
  }
  return [chosen ?? stored, choose] as const
}
function readView(): View {
  try {
    return window.localStorage.getItem(VIEW) === 'cards' ? 'cards' : 'table'
  } catch {
    return 'table'
  }
}

type Counted = { question: string; n: number; more: boolean }
type SearchFilterSheetProps = {
  sheet: SheetState
  value: CommitteeQuery
  onChange: (next: CommitteeQuery) => void
  schools: SchoolOption[]
  /** What the page knows already: how many there are in all, once the last one is on it */
  known: Counted | null
  onShow: (chosen: CommitteeQuery) => void
}

/** The sheet's own choice, with «Показать {n}» counted while it changes. Nothing happens to the page before that tap. */
function SearchFilterSheet({ sheet, value, onChange, schools, known, onShow }: SearchFilterSheetProps) {
  const t = useTranslations('committee')
  const tFeed = useTranslations('volunteer.feed')
  const [typed, setTyped] = useState(nothingTyped)
  const chosen = withTyped(value, typed)
  const question = committeeHref({ ...normalizeCommitteeQuery(chosen), page: 1 })
  const [counted, setCounted] = useState(known)
  const now = counted?.question === question ? counted : null

  // Only the last choice counts: a late answer about an earlier one is dropped.
  const asked = useRef(question)
  const count = useEffectEvent(async () => {
    asked.current = question
    if (now) return
    const result = await countCommitteeResults({ query: chosen }).catch(() => null)
    if (result?.ok && asked.current === question) setCounted({ question, ...result.data })
  })
  useEffect(() => {
    const timer = setTimeout(() => void count(), DEBOUNCE)
    return () => clearTimeout(timer)
  }, [question])

  return (
    <FilterSheet
      {...sheet}
      count={now && now.n}
      labels={{
        reset: tFeed('reset'),
        show: (n) => (now?.more ? t('filter.showAtLeast', { n }) : tFeed('show', { n })),
        found: (n) => (now?.more ? t('countAtLeast', { n }) : t('count', { n })),
      }}
      onReset={() => {
        onChange(withoutFilters(value))
        setTyped(nothingTyped)
      }}
      onShow={() => onShow(chosen)}
      resetTestId="filter-reset"
      showTestId="filter-apply"
      data-testid="committee-filter-sheet"
    >
      <FilterFields value={value} onChange={onChange} typed={typed} onTyped={setTyped} schools={schools} />
    </FilterSheet>
  )
}
