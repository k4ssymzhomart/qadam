'use client'
import { useRouter, useSearchParams } from 'next/navigation'
import { useTranslations } from 'next-intl'
import {
  useEffect,
  useEffectEvent,
  useId,
  useRef,
  useState,
  useSyncExternalStore,
  useTransition,
  type KeyboardEvent,
  type MouseEvent,
} from 'react'
import { isStandalone } from '@/components/pwa/install-store'
import { SEARCH_FIELD } from '@/components/shell/search-entry'
import { Button } from '@/components/ui/button'
import { Chip } from '@/components/ui/chip'
import { ChipGroup } from '@/components/ui/chip-group'
import { EmptyState } from '@/components/ui/empty-state'
import { Notice } from '@/components/ui/notice'
import { SearchField } from '@/components/ui/search-field'
import { Skeleton } from '@/components/ui/skeleton'
import { Spinner } from '@/components/ui/spinner'
import { trackClientEvent } from '@/features/analytics/actions'
import { bucket } from '@/features/analytics/buckets'
import { cn } from '@/lib/cn'
import { clearRecent, readRecent, rememberSearch } from '../recent'
import { isSearchable, parseSearch, searchHref, tidySearch, type SearchChip } from '../state'
import type { SearchSection } from '../types'
import { useSearch, type SearchAnswer } from '../use-search'
import { RecentSearches } from './recent-searches'
import { SearchResults } from './search-results'

const DEBOUNCE = 250 // docs/03 §15.1
const FOUND = [0, 1, 3, 6, 11]

type SearchScreenProps = {
  /** Whose answers these are */
  viewerId: string
  /** Where this person can find anything */
  sections: SearchSection[]
  /** Students are «ты», everybody else «вы» */
  student: boolean
  /** Where «Отмена» leads when the visit began here */
  home: string
}
type WithNavigation = Window & { navigation?: { canGoBack: boolean } }

const never = () => () => {}
const countOf = (groups: { hits: unknown[] }[]) => groups.reduce((n, { hits }) => n + hits.length, 0)
/** Somebody types on, or takes letters back: still one search */
const isSame = (a: string, b: string) =>
  a.toLowerCase().startsWith(b.toLowerCase()) || b.toLowerCase().startsWith(a.toLowerCase())

/**
 * /search (docs/02 §7.34) [F5.1]. The address holds the text and the chip, so a reload and Back give the same list; the
 * page itself is never asked again. What is typed goes to the search and to this device, nowhere else.
 */
export function SearchScreen({ viewerId, sections, student, home }: SearchScreenProps) {
  const t = useTranslations('search')
  const tUi = useTranslations('ui')
  const tErrors = useTranslations('errors')
  const router = useRouter()
  const params = useSearchParams()
  const hintId = useId()
  const field = useRef<HTMLInputElement>(null)
  const list = useRef<HTMLDivElement>(null)

  const [first] = useState(() => parseSearch({ q: params.get('q') ?? '', s: params.get('s') ?? '' }))
  const [text, setText] = useState(first.q)
  /** What is searched for: the text, a moment after the last letter */
  const [q, setQ] = useState(first.q)
  const [section, setSection] = useState<SearchChip>(sections.find((one) => one === first.section) ?? 'all')
  // The device is asked once the page runs, after `DeviceOwner` has taken away what somebody else has left on it.
  const running = useSyncExternalStore(
    never,
    () => true,
    () => false,
  )
  const [remembered, setRecent] = useState<string[] | null>(null)
  const recent = remembered ?? (running ? readRecent() : [])

  const show = (next: { q?: string; section?: SearchChip }) => {
    const state = { q, section, ...next }
    setQ(state.q)
    setSection(state.section)
    const address = searchHref(state)
    if (address !== window.location.pathname + window.location.search) window.history.replaceState(null, '', address)
  }

  // From its first letters to its last it is one search: it stands once in «Недавние» and is counted once, at its end.
  const run = useRef<{ q: string; found: number; clicked: boolean; kept?: string } | null>(null)
  const end = () => {
    if (!run.current) return
    const { found, clicked } = run.current
    run.current = null
    const filters_count = section === 'all' ? 0 : 1
    const props = { surface: 'global', filters_count, results_bucket: bucket(found, FOUND), clicked }
    void trackClientEvent('search_performed', props, isStandalone()).catch(() => {})
  }
  const onAnswer = ({ q, groups }: SearchAnswer) => {
    if (run.current && !isSame(run.current.q, q)) end()
    const { clicked = false, kept } = run.current ?? {}
    run.current = { q, found: countOf(groups), clicked, kept }
    // A word that finds nothing is no help next time, and letters taken back do not shorten what was found
    if (run.current.found > 0 && (kept?.length ?? 0) < q.length) keep(q)
  }
  const keep = (q: string) => {
    setRecent(rememberSearch(q, run.current?.kept))
    if (run.current) run.current.kept = q
  }
  const { answer, asking, failed, retry } = useSearch(viewerId, q, onAnswer)

  const settle = (typed: string) => {
    const next = tidySearch(typed)
    if (next === '') end()
    if (next !== q) show({ q: next })
  }
  /**
   * The page this one is being left for. For the router a new address is a newer step than the tap, so the letters typed
   * just before it are no longer written there, or the page would never come.
   */
  const goingTo = useRef<string | null>(null)
  const settleLater = useEffectEvent((typed: string) => {
    if (goingTo.current === null) settle(typed)
  })
  useEffect(() => {
    const timer = setTimeout(() => settleLater(text), text ? DEBOUNCE : 0)
    return () => clearTimeout(timer)
  }, [text])
  const leaving = useEffectEvent(end)
  useEffect(() => () => leaving(), [])

  // Until the page of a result is here, the list shows that it is on its way.
  const [opening, startOpening] = useTransition()
  const open = (event: MouseEvent) => {
    const link = (event.target as Element).closest('a')
    if (!link || !answer) return
    // Whoever comes back finds the list there already, without an answer to count
    run.current ??= { q: answer.q, found: countOf(answer.groups), clicked: true }
    run.current.clicked = true
    keep(answer.q)
    if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return // a new tab: the browser's
    event.preventDefault()
    // A second tap waits for the first: a student reads every view of a committee
    if (opening && goingTo.current === link.pathname) return
    goingTo.current = link.pathname
    startOpening(() => router.push(link.pathname))
  }
  const cancel = () => {
    goingTo.current = home
    const { navigation, history } = window as WithNavigation
    if (navigation ? navigation.canGoBack : history.length > 1) router.back()
    else router.push(home)
  }

  const typed = tidySearch(text)
  const enough = isSearchable(typed)
  const answered = enough && answer && isSame(answer.q, typed) ? answer : null
  const groups = answered?.groups.filter((group) => section === 'all' || group.section === section) ?? []
  const tooShort = typed !== '' && !enough && typed === q
  const nothing = answered !== null && !failed && groups.length === 0
  const busy = asking || opening

  /** Up and down between the field and the rows, Escape back to the field and out of the search */
  const onKeyDown = (event: KeyboardEvent) => {
    if (event.nativeEvent.isComposing || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return
    const active = document.activeElement
    const rows = [...(list.current?.querySelectorAll<HTMLElement>('li a, li button') ?? [])]
    const at = rows.findIndex((row) => row === active)
    const outside = active === field.current || active === list.current
    if (at < 0 && !outside) return
    let target: HTMLElement | null | undefined
    if (event.key === 'ArrowDown') target = rows[at + 1]
    else if (event.key === 'ArrowUp') target = at > 0 ? rows[at - 1] : at === 0 ? field.current : null
    else if (event.key === 'Escape') {
      event.preventDefault()
      if (active !== field.current) target = field.current
      else if (text) return setText('')
      else return cancel()
    }
    if (!target) return
    event.preventDefault()
    target.focus()
  }

  return (
    <div className="mx-auto w-full max-w-reading" onKeyDown={onKeyDown} data-testid="search">
      <h1 className="sr-only">{tUi('search')}</h1>
      <div className="sticky top-0 z-(--z-sticky) bg-white pt-[calc(var(--safe-top)+0.5rem)] pb-2 md:pt-6 lg:pt-10 [@media(max-height:30rem)]:static">
        <div className="flex flex-wrap items-center gap-x-1 px-page max-[359px]:px-page-sm">
          <SearchField
            ref={field}
            id={SEARCH_FIELD}
            size="lg"
            autoFocus={first.q === ''} // with a list to come back to, a keyboard over it would hide it
            value={text}
            onChange={(value) => {
              goingTo.current = null // whoever types on stays
              setText(value)
            }}
            onSubmit={(value) => {
              settle(value)
              // The keyboard of a phone makes room for what was found
              if (window.matchMedia('(pointer: coarse)').matches) list.current?.focus({ preventScroll: true })
            }}
            name="q" // Enter before React runs sends the form itself: the address of this page
            placeholder={t(sections.includes('profiles') ? 'placeholderStaff' : 'placeholder')}
            aria-describedby={tooShort ? hintId : undefined}
            resultCount={answered && !busy && !failed ? countOf(groups) : undefined}
            trailing={busy && <Spinner size={20} className="mr-3" />}
            className="min-w-0 flex-[1_1_10rem]"
            data-testid="search-input"
          />
          <Button variant="ghost" onClick={cancel} className="-mr-3" data-testid="search-cancel">
            {tUi('cancel')}
          </Button>
        </div>
        <p id={hintId} role="status" className="px-page text-small text-muted max-[359px]:px-page-sm">
          {tooShort && <span className="block px-4 pt-2">{t('minChars')}</span>}
        </p>
        <ChipGroup
          selection="single"
          layout="scroll"
          legend={t('sectionLabel')}
          // A mouse cannot push the row aside, and in Kazakh it is longer than the column
          className="mt-2 md:[&>div]:flex-wrap md:[&>div]:mask-none"
        >
          {(['all', ...sections] as const).map((chip) => (
            <Chip
              key={chip}
              as="radio"
              name="s"
              value={chip}
              label={t(`sections.${chip}`)}
              selected={section === chip}
              onChange={() => show({ section: chip })}
              data-testid={`search-chip-${chip}`}
            />
          ))}
        </ChipGroup>
      </div>
      <div
        ref={list}
        tabIndex={-1}
        aria-busy={busy || undefined}
        className="@container px-page pb-[calc(2.5rem+var(--safe-bottom))] focus:outline-hidden max-[359px]:px-page-sm [&_:is(a,button)]:scroll-mt-44"
      >
        {enough && failed && (
          <Notice
            live="alert"
            className="mt-4"
            action={
              <Button variant="white" size="sm" onClick={retry}>
                {tUi('retry')}
              </Button>
            }
            data-testid="search-failed"
          >
            {tErrors('load')}
          </Notice>
        )}
        {enough && !failed && !answered && <Skeleton variant="row" count={4} className="mt-4" />}
        {answered && !failed && groups.length > 0 && (
          <div
            onClickCapture={open}
            className={cn('transition-opacity duration-(--dur-fast)', busy && 'opacity-60 delay-150')}
          >
            <SearchResults
              groups={groups}
              whole={section !== 'all'}
              onSection={(next) => {
                show({ section: next })
                window.scrollTo(0, 0)
                list.current?.focus({ preventScroll: true }) // the button has gone with the short list
              }}
            />
          </div>
        )}
        {nothing && (
          <EmptyState
            size="section"
            art="search-speech"
            title={t(student ? 'empty' : 'emptyStaff')}
            className="mt-6"
            data-testid="search-empty"
          />
        )}
        {recent.length > 0 && (typed === '' || nothing) && (
          <RecentSearches
            searches={recent}
            onPick={(search) => {
              setText(search)
              show({ q: tidySearch(search) })
              list.current?.focus({ preventScroll: true }) // the row goes; no keyboard over what comes
            }}
            onClear={() => {
              clearRecent()
              setRecent([])
              field.current?.focus()
            }}
          />
        )}
      </div>
    </div>
  )
}
