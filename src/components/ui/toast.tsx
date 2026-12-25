'use client'

import { useTranslations } from 'next-intl'
import {
  createContext,
  useContext,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
  type ComponentPropsWithoutRef,
  type FocusEvent,
  type ReactNode,
} from 'react'
import { cn } from '@/lib/cn'
import { Glyph } from './glyph'
import { IconButton } from './icon-button'
import { Notice } from './notice'

export type ToastTone = 'neutral' | 'success' | 'error'
export type ToastAction = { label: string; onClick: () => void }
export type ToastOptions = {
  /** Past tense, at most six words (docs/02 §8.7). */
  message: string
  tone?: ToastTone
  /** e.g. an undo; tapping it also dismisses the toast. Never the only way to do something. */
  action?: ToastAction
  /** In ms: 4 s, 6 s with an action, 8 s for errors by default; `Infinity` keeps it until dismissed. */
  duration?: number
}

type ToastRecord = { id: number; message: string; tone: ToastTone; action?: ToastAction; duration: number }
/** An open sheet: it shows what is said from its opening on (`from` = the first toast id that belongs to it). */
type Outlet = { id: string; from: number }
type Snapshot = { toasts: readonly ToastRecord[]; outlets: readonly Outlet[] }
type ToastStore = {
  subscribe: (listener: () => void) => () => void
  getSnapshot: () => Snapshot
  show: (options: ToastOptions) => number
  dismiss: (id: number) => void
  dismissErrors: () => void
  claim: (id: string) => () => void
}

const MAX_STACK = 2 // docs/02 §5.4.5: at most two stacked, newest on top
const NONE: readonly ToastRecord[] = []
const EMPTY: Snapshot = { toasts: NONE, outlets: [] }
const serverSnapshot = () => EMPTY

/** The sheet a toast belongs to, or undefined: then the page's `Toaster` shows it. */
const outletOf = ({ outlets }: Snapshot, toast: ToastRecord) => outlets.findLast((o) => o.from <= toast.id)

/** One count for all stores: a caller may still hold the id of a toast from the page before. */
let nextId = 1

function createToastStore(): ToastStore {
  let state = EMPTY
  const listeners = new Set<() => void>()
  const set = (next: Partial<Snapshot>) => {
    state = { ...state, ...next }
    listeners.forEach((listener) => listener())
  }
  const keep = (test: (toast: ToastRecord) => boolean) => {
    const toasts = state.toasts.filter(test)
    if (toasts.length !== state.toasts.length) set({ toasts })
  }
  return {
    subscribe: (listener) => {
      listeners.add(listener)
      return () => listeners.delete(listener)
    },
    getSnapshot: () => state,
    show: ({ message, tone = 'neutral', action, duration }) => {
      if (typeof window === 'undefined') return 0 // toasts answer user actions; never on the server
      const id = nextId++
      const ms = duration ?? (tone === 'error' ? 8000 : action ? 6000 : 4000)
      set({ toasts: [...state.toasts, { id, message, tone, action, duration: ms }].slice(-MAX_STACK) })
      return id
    },
    dismiss: (id) => keep((toast) => toast.id !== id),
    dismissErrors: () => keep((toast) => toast.tone !== 'error'),
    claim: (id) => {
      set({ outlets: [...state.outlets, { id, from: nextId }] })
      return () => set({ outlets: state.outlets.filter((o) => o.id !== id) })
    },
  }
}

// Used when no ToastProvider wraps the tree, so a shell can render just <Toaster /> and pages can call useToast().
const ToastContext = createContext<ToastStore>(createToastStore())

/** Optional: scopes toasts to a subtree (the shell, a test, the gallery). */
export function ToastProvider({ children }: { children: ReactNode }) {
  const [store] = useState(createToastStore)
  return <ToastContext value={store}>{children}</ToastContext>
}

/**
 * `show({ message, tone, action, duration })` returns the toast id; `dismiss(id)` removes it early, `dismissErrors()`
 * clears what the last attempt left before a new one.
 */
export function useToast() {
  const store = useContext(ToastContext)
  return useMemo(() => ({ show: store.show, dismiss: store.dismiss, dismissErrors: store.dismissErrors }), [store])
}

/**
 * What is said while a modal sheet is open, inside that sheet (docs/02 §5.4.6): a toast would lie under the top layer
 * on an inert page. An error stays until the next attempt or until the sheet closes; the rest leaves after its time.
 * What was read here is not said again on the page; what is said in the moment the sheet closes goes to the page.
 */
export function SheetMessages({ open, className }: { open: boolean; className?: string }) {
  const store = useContext(ToastContext)
  const state = useSyncExternalStore(store.subscribe, store.getSnapshot, serverSnapshot)
  const id = useId()
  const root = useRef<HTMLDivElement>(null)
  const said = useRef(new Set<number>())

  useEffect(() => {
    if (!open) return
    const ids = said.current
    const release = store.claim(id)
    return () => {
      ids.forEach((said) => store.dismiss(said))
      ids.clear()
      release()
    }
  }, [open, store, id])

  const mine = open ? state.toasts.filter((toast) => outletOf(state, toast)?.id === id) : NONE
  const latest = mine.at(-1)
  const replaced = mine.length > 1 ? mine[0]?.id : undefined
  useEffect(() => {
    if (replaced !== undefined) store.dismiss(replaced)
  }, [replaced, store])
  useEffect(() => {
    if (!latest) return
    said.current.add(latest.id)
    root.current?.scrollIntoView?.({ block: 'nearest' })
    if (latest.tone === 'error' || !Number.isFinite(latest.duration)) return
    const timer = window.setTimeout(() => store.dismiss(latest.id), latest.duration)
    return () => window.clearTimeout(timer)
  }, [latest, store])

  if (!latest) return null
  return (
    <div ref={root} className={className}>
      <Notice
        key={latest.id}
        tone={latest.tone === 'error' ? 'danger' : latest.tone}
        live={latest.tone === 'error' ? 'alert' : 'status'}
        data-testid="sheet-message"
      >
        {latest.message}
      </Notice>
    </div>
  )
}

type ToasterProps = Omit<ComponentPropsWithoutRef<'div'>, 'children'> & {
  /**
   * What the stack clears below 768 px: AppShell's tab bar (default; from 768 px it also clears the rail), a focused
   * flow's ActionBar, or nothing. From 768 px the stack sits bottom-left, 24 px in.
   */
  placement?: 'tabbar' | 'actionbar' | 'bottom'
}

const PLACEMENT = {
  // A focused page takes the tab bar away and may bring an ActionBar, which is taller
  tabbar:
    'bottom-[calc(max(var(--tabbar-h),var(--actionbar-h,0px))+0.75rem)] md:left-[calc(var(--spacing-rail)+1.5rem)]',
  // --actionbar-h is the bar's measured height with its safe area (ActionBar): one button or two, one line or more
  actionbar: 'bottom-[calc(var(--actionbar-h,calc(var(--spacing-actionbar)+var(--safe-bottom)))+0.75rem)] md:left-6',
  bottom: 'bottom-[calc(var(--safe-bottom)+0.75rem)] md:left-6',
} as const
const COLUMN = 'flex flex-col items-center gap-2 md:items-start'

/**
 * The toast region, once per shell (docs/02 §5.4.5). Two live regions exist from the first render so screen readers
 * announce what is added: `role="status"` for neutral and success, `role="alert"` for errors. Toasts never take focus.
 */
export function Toaster({ placement = 'tabbar', className, ...rest }: ToasterProps) {
  const store = useContext(ToastContext)
  const state = useSyncExternalStore(store.subscribe, store.getSnapshot, serverSnapshot)
  const newestFirst = state.toasts.filter((toast) => !outletOf(state, toast)).reverse()
  const errors = newestFirst.filter((toast) => toast.tone === 'error')
  const others = newestFirst.filter((toast) => toast.tone !== 'error')
  const errorsOnTop = (errors[0]?.id ?? 0) > (others[0]?.id ?? 0)
  const both = errors.length > 0 && others.length > 0
  const render = (toast: ToastRecord) => <ToastView key={toast.id} toast={toast} onDismiss={store.dismiss} />

  return (
    <div
      data-testid="toaster"
      className={cn(
        // container: with large text the message goes under its icon and close button
        'pointer-events-none fixed inset-x-[24px] z-(--z-toast) mx-auto flex max-w-85.5 flex-col max-md:@container max-[359px]:inset-x-[16px]',
        'md:right-auto md:bottom-6 md:mx-0',
        PLACEMENT[placement],
        className,
      )}
      {...rest}
    >
      <div
        role="alert"
        aria-atomic="false"
        className={cn(COLUMN, errorsOnTop ? 'order-first' : 'order-last', both && !errorsOnTop && 'mt-2')}
      >
        {errors.map(render)}
      </div>
      <div role="status" aria-atomic="false" className={cn(COLUMN, both && errorsOnTop && 'mt-2')}>
        {others.map(render)}
      </div>
    </div>
  )
}

const ACTION =
  '-my-3 inline-flex min-h-11 shrink-0 items-center text-label font-semibold text-white underline-offset-4 hover:underline focus-visible:underline'

/** The ink pill; its timer pauses while a mouse is over it or it holds focus. */
function ToastView({ toast, onDismiss }: { toast: ToastRecord; onDismiss: (id: number) => void }) {
  const t = useTranslations('ui')
  const [hovered, setHovered] = useState(false)
  const [focused, setFocused] = useState(false)
  const { id, tone, message, action, duration } = toast
  const paused = hovered || focused

  useEffect(() => {
    if (paused || !Number.isFinite(duration)) return
    const timer = window.setTimeout(() => onDismiss(id), duration)
    return () => window.clearTimeout(timer)
  }, [paused, duration, id, onDismiss])

  return (
    <div
      data-testid="toast"
      data-tone={tone}
      data-surface="ink"
      onPointerEnter={(event) => setHovered(event.pointerType === 'mouse')} // a tap would hold it for good
      onPointerLeave={() => setHovered(false)}
      onFocus={() => setFocused(true)}
      onBlur={(event: FocusEvent<HTMLDivElement>) => {
        if (!event.currentTarget.contains(event.relatedTarget as Node | null)) setFocused(false)
      }}
      className="pointer-events-auto flex min-h-12 w-fit max-w-full items-center gap-3 rounded-pill bg-ink px-5 py-3 text-label text-white shadow-toast motion-safe:animate-fade-in @max-[16rem]:flex-wrap @max-[16rem]:px-4"
    >
      {tone !== 'neutral' && (
        <span
          aria-hidden="true"
          className={cn(
            'flex size-5 shrink-0 items-center justify-center rounded-full',
            tone === 'success' ? 'bg-success' : 'bg-danger',
          )}
        >
          <Glyph name={tone === 'success' ? 'check' : 'close'} size={16} />
        </span>
      )}
      <p className="min-w-0 @max-[16rem]:order-last @max-[16rem]:basis-full">{message}</p>
      {action && (
        <button
          type="button"
          className={ACTION}
          onClick={() => {
            action.onClick()
            onDismiss(id)
          }}
        >
          {action.label}
        </button>
      )}
      {tone === 'error' && (
        <IconButton
          glyph="close"
          label={t('close')}
          variant="ink"
          size="sm"
          className="-my-3 -mr-3 @max-[16rem]:ml-auto"
          onClick={() => onDismiss(id)}
        />
      )}
    </div>
  )
}
