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
  type MouseEvent,
  type ReactNode,
} from 'react'
import { useOnline } from '@/components/pwa/use-online'
import { Chip } from '@/components/ui/chip'
import { ChipGroup } from '@/components/ui/chip-group'
import { SearchField } from '@/components/ui/search-field'
import { Spinner } from '@/components/ui/spinner'
import { useToast } from '@/components/ui/toast'
import { cn } from '@/lib/cn'
import { exploreHref, exploreQuery, tidyQuery, type ExploreState } from '../state'

const DEBOUNCE = 250

type Go = (next: ExploreState, options?: { replace?: boolean }) => void
type Explore = {
  /** What is on the screen, or on its way there */
  state: ExploreState
  pending: boolean
  go: Go
  /** For a `Link` to another view of the showcase: it answers at once, like the chips, and keeps its address. */
  linkTo: (next: ExploreState) => {
    href: string
    prefetch: false
    onNavigate: (event: { preventDefault: () => void }) => void
  }
}
const ExploreContext = createContext<Explore | null>(null)
/** For what the server put inside `ExploreControls` */
export function useExplore(): Explore {
  const explore = useContext(ExploreContext)
  if (!explore) throw new Error('useExplore outside ExploreControls')
  return explore
}

type ExploreControlsProps = {
  /** As the page read it from its address */
  state: ExploreState
  /** What the chip and the search have found, said aloud; null for the whole showcase */
  found: { shown: number; more: boolean } | null
  children: ReactNode
}

/**
 * Chips and search of `/explore` (P4-S17). The address holds both, so Back, a reload and a shared link show the same
 * list. The chips answer at once; the list stays, dimmed, until another one, or the page of a card, is here.
 */
export function ExploreControls({ state, found, children }: ExploreControlsProps) {
  const t = useTranslations('explore')
  const tUi = useTranslations('ui')
  const router = useRouter()
  const toast = useToast()
  const online = useOnline()
  const hintId = useId()
  const [pending, start] = useTransition()
  const [shown, show] = useOptimistic(state)

  const offline = useRef(0)
  const top = useRef<HTMLDivElement>(null)
  const list = useRef<HTMLDivElement>(null)
  const moved = useRef(false)
  /** Without a connection the list stays, and says why */
  const connected = () => {
    toast.dismiss(offline.current)
    if (!online) offline.current = toast.show({ message: tUi('offlineAction') })
    return online
  }
  const go: Go = (next, { replace = false } = {}) => {
    const address = exploreHref(next)
    if (address === exploreHref(shown) || !connected()) return
    moved.current = next.page === 1
    start(() => {
      show(next)
      router[replace ? 'replace' : 'push'](address, { scroll: false })
    })
  }
  const linkTo: Explore['linkTo'] = (next) => ({
    href: exploreHref(next),
    prefetch: false, // this very page with another list: it is asked for when somebody wants it
    onNavigate: (event) => {
      event.preventDefault()
      go(next)
    },
  })

  // The page of a card may have to answer 404, so it is not streamed and has no skeleton (Next.js, loading.js): until it
  // is here, the list shows that it is on its way.
  const [opening, startOpening] = useTransition()
  const openCard = (event: MouseEvent) => {
    const link = (event.target as Element).closest('a')
    if (!link?.pathname.startsWith('/explore/')) return
    if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return // a new tab, a download: the browser's
    event.preventDefault()
    if (connected()) startOpening(() => router.push(link.pathname))
  }

  // Another list begins at its first card, also for somebody who tapped «Все ›» far below. That link has gone with its
  // section, and the keyboard goes on from the list.
  const address = exploreHref(state)
  useEffect(() => {
    if (!moved.current) return
    moved.current = false
    if (top.current!.getBoundingClientRect().top < 0) top.current!.scrollIntoView()
    if (document.activeElement === document.body) list.current!.focus({ preventScroll: true })
  }, [address])

  // The field keeps what is being typed: the address only has the tidied text, and later. It takes the text of the
  // address when that changed by itself (Back, a link).
  const [text, setText] = useState(state.q)
  const [asked, setAsked] = useState(state.q)
  const [seen, setSeen] = useState(state.q)
  if (seen !== state.q) {
    setSeen(state.q)
    if (state.q !== asked) {
      setAsked(state.q)
      setText(state.q)
    }
  }
  /** The text that turned out to be too short: said when somebody stops there, not after every first letter */
  const [short, setShort] = useState<string | null>(null)
  const search = (typed: string) => {
    const tidy = tidyQuery(typed)
    const q = exploreQuery({ q: tidy }) ?? ''
    setShort(tidy && !q ? typed : null)
    if (q === (exploreQuery(shown) ?? '')) return
    if (online) setAsked(q)
    go({ ...shown, q, page: 1 }, { replace: true })
  }
  const searchLater = useEffectEvent(search)
  useEffect(() => {
    const timer = setTimeout(() => searchLater(text), text ? DEBOUNCE : 0)
    return () => clearTimeout(timer)
  }, [text, online])
  const tooShort = short === text
  const busy = pending || opening

  const chip = (key: ExploreState['chip'], label: string) => (
    <Chip
      as="link"
      label={label}
      selected={shown.chip === key}
      {...linkTo({ ...shown, chip: key, page: 1 })}
      data-testid={`explore-chip-${key}`}
    />
  )
  return (
    <ExploreContext value={{ state: shown, pending, go, linkTo }}>
      <div className="mx-auto max-w-landing pb-16 lg:px-page-lg">
        <div
          ref={top}
          className="flex scroll-mt-14 flex-col gap-3 pt-5 lg:scroll-mt-20 lg:flex-row lg:items-start lg:justify-between lg:gap-6 lg:pt-8"
        >
          {/* From 1200 px the row starts where the cards do: the room at its ends is for swiping */}
          <ChipGroup selection="none" layout="scroll" legend={tUi('filters')} className="lg:-ml-page">
            {chip('all', t('chip.all'))}
            {chip('projects', t('chip.projects'))}
            {chip('research', t('chip.research'))}
            {chip('volunteering', t('chip.volunteering'))}
            {chip('hackathons', t('chip.hackathons'))}
          </ChipGroup>
          <div className="px-page max-[359px]:px-page-sm lg:w-90 lg:shrink-0 lg:px-0">
            <SearchField
              value={text}
              onChange={setText}
              onSubmit={search}
              name="q" // Enter before React runs sends the form itself: the address of this page
              placeholder={t('search')}
              aria-label={t('search')}
              aria-describedby={tooShort ? hintId : undefined}
              trailing={busy && <Spinner size={20} className="mr-3" />}
              data-testid="explore-search"
            />
            <p id={hintId} role="status" className="text-small text-muted">
              {tooShort && <span className="block px-4 pt-2">{t('searchMin')}</span>}
            </p>
            <p role="status" className="sr-only">
              {!pending &&
                found &&
                (found.more ? t('foundMore', { n: found.shown }) : tUi('found', { n: found.shown }))}
            </p>
          </div>
        </div>
        <div
          ref={list}
          role="region"
          tabIndex={-1}
          aria-label={t('title')}
          aria-busy={busy || undefined}
          onClickCapture={openCard}
          className={cn(
            'px-page transition-opacity duration-(--dur-fast) focus:outline-hidden max-[359px]:px-page-sm lg:px-0',
            // Not for a longer list, which only adds to this one, and not for an answer that is here at once
            (opening || (pending && shown.page === 1)) && 'opacity-60 delay-150',
          )}
          data-testid="explore-list"
        >
          {children}
        </div>
      </div>
    </ExploreContext>
  )
}
