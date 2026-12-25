'use client'

import { useTranslations } from 'next-intl'
import {
  createContext,
  useContext,
  useEffect,
  useMemo,
  useState,
  useSyncExternalStore,
  type ComponentPropsWithoutRef,
  type FocusEvent,
  type ReactNode,
} from 'react'
import { cn } from '@/lib/cn'
import { Glyph } from './glyph'
import { IconButton } from './icon-button'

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
type ToastStore = {
  subscribe: (listener: () => void) => () => void
  getSnapshot: () => readonly ToastRecord[]
  show: (options: ToastOptions) => number
  dismiss: (id: number) => void
}

const MAX_STACK = 2 // docs/02 §5.4.5: at most two stacked, newest on top
const NONE: readonly ToastRecord[] = []
const serverSnapshot = () => NONE

function createToastStore(): ToastStore {
  let toasts = NONE
  let nextId = 1
  const listeners = new Set<() => void>()
  const emit = () => listeners.forEach((listener) => listener())
  return {
    subscribe: (listener) => {
      listeners.add(listener)
      return () => listeners.delete(listener)
    },
    getSnapshot: () => toasts,
    show: ({ message, tone = 'neutral', action, duration }) => {
      if (typeof window === 'undefined') return 0 // toasts answer user actions; never on the server
      const id = nextId++
      const ms = duration ?? (tone === 'error' ? 8000 : action ? 6000 : 4000)
      toasts = [...toasts, { id, message, tone, action, duration: ms }].slice(-MAX_STACK)
      emit()
      return id
    },
    dismiss: (id) => {
      const next = toasts.filter((toast) => toast.id !== id)
      if (next.length === toasts.length) return
      toasts = next
      emit()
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

/** `show({ message, tone, action, duration })` returns the toast id; `dismiss(id)` removes it early. */
export function useToast() {
  const store = useContext(ToastContext)
  return useMemo(() => ({ show: store.show, dismiss: store.dismiss }), [store])
}

type ToasterProps = Omit<ComponentPropsWithoutRef<'div'>, 'children'> & {
  /**
   * What the stack clears below 768 px: AppShell's tab bar (default; from 768 px it also clears the rail), a focused
   * flow's ActionBar, or nothing. From 768 px the stack sits bottom-left, 24 px in.
   */
  placement?: 'tabbar' | 'actionbar' | 'bottom'
}

const PLACEMENT = {
  tabbar: 'bottom-[calc(var(--tabbar-h)+0.75rem)] md:left-[calc(var(--spacing-rail)+1.5rem)]',
  actionbar: 'bottom-[calc(var(--spacing-actionbar)+var(--safe-bottom)+0.75rem)] md:left-6',
  bottom: 'bottom-[calc(var(--safe-bottom)+0.75rem)] md:left-6',
} as const
const COLUMN = 'flex flex-col items-center gap-2 md:items-start'

/**
 * The toast region, once per shell (docs/02 §5.4.5). Two live regions exist from the first render so screen readers
 * announce what is added: `role="status"` for neutral and success, `role="alert"` for errors. Toasts never take focus.
 */
export function Toaster({ placement = 'tabbar', className, ...rest }: ToasterProps) {
  const store = useContext(ToastContext)
  const toasts = useSyncExternalStore(store.subscribe, store.getSnapshot, serverSnapshot)
  const newestFirst = [...toasts].reverse()
  const errors = newestFirst.filter((toast) => toast.tone === 'error')
  const others = newestFirst.filter((toast) => toast.tone !== 'error')
  const errorsOnTop = (errors[0]?.id ?? 0) > (others[0]?.id ?? 0)
  const both = errors.length > 0 && others.length > 0
  const render = (toast: ToastRecord) => <ToastView key={toast.id} toast={toast} onDismiss={store.dismiss} />

  return (
    <div
      data-testid="toaster"
      className={cn(
        'pointer-events-none fixed inset-x-6 z-(--z-toast) mx-auto flex max-w-85.5 flex-col max-[359px]:inset-x-4',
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

/** The ink pill; its timer pauses while it is hovered or holds focus. */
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
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
      onFocus={() => setFocused(true)}
      onBlur={(event: FocusEvent<HTMLDivElement>) => {
        if (!event.currentTarget.contains(event.relatedTarget as Node | null)) setFocused(false)
      }}
      className="pointer-events-auto flex min-h-12 w-fit max-w-full items-center gap-3 rounded-pill bg-ink px-5 py-3 text-label text-white shadow-toast motion-safe:animate-fade-in"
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
      <p className="min-w-0">{message}</p>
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
          className="-my-3 -mr-3"
          onClick={() => onDismiss(id)}
        />
      )}
    </div>
  )
}
