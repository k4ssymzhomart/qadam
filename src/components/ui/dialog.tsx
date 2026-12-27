'use client'

import { useTranslations } from 'next-intl'
import {
  useEffect,
  useId,
  useRef,
  type ComponentPropsWithoutRef,
  type MouseEvent,
  type PointerEvent,
  type ReactNode,
  type SyntheticEvent,
} from 'react'
import type { ArtName } from '@/config/art'
import { cn } from '@/lib/cn'
import { focusPressed, restoreFocus, whatWasPressed, withoutRing, type Pressed } from '@/lib/restore-focus'
import { Art } from './art'
import { IconButton } from './icon-button'
import { SheetMessages } from './toast'

export type DialogSize = 'auto' | 'tall'
export type DialogWidth = 480 | 640

type Own = {
  /** Controlled: `showModal()` when it turns true, `close()` when it turns false. */
  open: boolean
  /** Esc, a backdrop tap (when `dismissible`) and the close button of `tall` ask the parent to close through this. */
  onClose: () => void
  /** After the native dialog has closed (exit motion done, focus back on the trigger). */
  onAfterClose?: () => void
  title: ReactNode
  /** 64 px, left-aligned above the title (`auto` only). */
  art?: ArtName
  description?: ReactNode
  children?: ReactNode
  /** The actions, stacked: the primary `Button size="lg" block`, then a ghost. */
  footer?: ReactNode
  /** `auto` = art, title, body, actions · `tall` = 90dvh, header row, scrolling body, footer pinned below it. */
  size?: DialogSize
  /** `tall` with text to read and nothing to press: the body takes the focus, so the arrow keys scroll it (WebKit). */
  reading?: boolean
  dismissible?: boolean
  /** Width of the centred dialog (also its cap below 768 px). */
  width?: DialogWidth
  /** `sheet`: a bottom sheet below 768 px that becomes this dialog from 768 px (what `Sheet` renders). */
  presentation?: 'dialog' | 'sheet'
  className?: string
}
export type DialogProps = Own & Omit<ComponentPropsWithoutRef<'dialog'>, keyof Own | 'onCancel'>

const EXIT_MS = 200 // docs/02 §5.4.1: 200 ms ease-exit out
/** The second tap of a quick double tap falls beside the sheet that the first one has opened, and would close it at once. */
const DOUBLE_TAP_MS = 500
const FIELD = [
  'input:not([type="hidden"]):not(:disabled)',
  'select:not(:disabled)',
  'textarea:not(:disabled)',
  'button[aria-haspopup="dialog"]:not(:disabled)', // a SelectField
].join(', ')

const BASE = cn(
  // white even when it opens from a coloured surface, so its focus ring is violet again
  '[--focus:var(--color-violet)]',
  // and read from the left, also when a centred page opens it
  'text-left',
  // the browser may hand the focus back to the dialog itself; a ring around the whole sheet would say nothing
  'outline-none',
  'max-h-[90dvh] overflow-hidden bg-white text-ink backdrop:bg-scrim motion-safe:backdrop:animate-fade-in',
  // exit: `data-closing` is set for EXIT_MS before close(); the enter animation is dropped so the transition shows
  'data-closing:animate-none data-closing:transition-[translate,opacity] data-closing:duration-200 data-closing:ease-exit',
  'data-closing:backdrop:animate-none data-closing:backdrop:opacity-0 data-closing:backdrop:transition-opacity data-closing:backdrop:duration-200',
)
const SURFACE = {
  dialog: 'm-auto w-[calc(100%-2rem)] rounded-sheet shadow-dialog motion-safe:animate-fade-in data-closing:opacity-0',
  sheet: cn(
    'mx-0 mt-auto mb-0 w-full max-w-none rounded-t-sheet shadow-sheet motion-safe:animate-sheet-up data-closing:translate-y-full',
    'md:m-auto md:w-[calc(100%-2rem)] md:rounded-sheet md:shadow-dialog md:motion-safe:animate-fade-in',
    'md:data-closing:translate-y-0 md:data-closing:opacity-0',
  ),
} as const
const WIDTH = {
  dialog: { 480: 'max-w-column', 640: 'max-w-reading' },
  sheet: { 480: 'md:max-w-column', 640: 'md:max-w-reading' },
} as const
/**
 * 18rem: on a phone of 320 px, and with text at 200 %, one long word can be wider than the sheet. Elsewhere hyphens would
 * only break words that need none.
 */
const TITLE = 'wrap-break-word @max-[18rem]:hyphens-auto'
/** Text at 200 % on a phone: the longest words of the buttons fit no line (as in `ActionBar`) */
const FOOTER = '@container flex flex-col gap-2 @max-[16rem]:*:hyphens-auto'
/** Bottom padding of the last block: the sheet clears the home indicator. */
const END = {
  dialog: 'pb-6 md:pb-8',
  sheet: 'pb-[calc(1.5rem+var(--safe-bottom))] md:pb-8',
} as const

const prefersMotion = () =>
  typeof window.matchMedia === 'function' && window.matchMedia('(prefers-reduced-motion: no-preference)').matches

/** docs/02 §5.4.1: initial focus = an element marked `data-autofocus`, else the first field, else the ink primary. */
function focusInitial(dialog: HTMLDialogElement) {
  const field = dialog.querySelector<HTMLElement>(FIELD)
  const target =
    dialog.querySelector<HTMLElement>('[data-autofocus]') ??
    (field && chosenRadio(field)) ??
    field ??
    dialog.querySelector<HTMLElement>('[data-variant="ink"]:not(:disabled)')
  target?.focus()
}

/** A radio group has one tab stop, its checked radio: start there instead of on the first option. */
function chosenRadio(field: HTMLElement): HTMLElement | null {
  if (!(field instanceof HTMLInputElement) || field.type !== 'radio') return null
  const group = field.closest('fieldset, [role="radiogroup"]')
  return group?.querySelector<HTMLElement>('input[type="radio"]:checked:not(:disabled)') ?? null
}

/**
 * Centred dialog (docs/02 §5.4.2): a native <dialog> opened with `showModal()`, so the top layer, the focus trap,
 * the inert page, Esc and the focus return come from the browser. Mark a control with `data-autofocus` to focus it
 * first (React's `autoFocus` does not survive a closed dialog).
 */
export function Dialog({
  open,
  onClose,
  onAfterClose,
  title,
  art,
  description,
  children,
  footer,
  size = 'auto',
  reading = false,
  dismissible = true,
  width = 480,
  presentation = 'dialog',
  className,
  ...rest
}: DialogProps) {
  const t = useTranslations('ui')
  const ref = useRef<HTMLDialogElement>(null)
  const text = useRef<HTMLDivElement>(null)
  const pressOnBackdrop = useRef(false)
  const shownAt = useRef(0)
  const opener = useRef<Pressed | null>(null)
  const titleId = useId()
  const descriptionId = useId()

  useEffect(() => {
    const dialog = ref.current
    if (!dialog) return
    if (open) {
      delete dialog.dataset.closing
      if (!dialog.open) {
        focusPressed()
        opener.current = whatWasPressed()
        withoutRing(() => {
          dialog.showModal()
          shownAt.current = performance.now()
          if (text.current) text.current.scrollTop = 0 // another text may have been read here
          focusInitial(dialog)
        })
      }
      return
    }
    if (!dialog.open) return
    if (!prefersMotion()) {
      withoutRing(() => dialog.close())
      return
    }
    dialog.dataset.closing = ''
    const timer = window.setTimeout(() => {
      delete dialog.dataset.closing
      withoutRing(() => dialog.close())
    }, EXIT_MS)
    return () => window.clearTimeout(timer)
  }, [open])

  // Esc: keep the dialog controlled by `open`
  function handleCancel(event: SyntheticEvent<HTMLDialogElement>) {
    if (event.target !== event.currentTarget) return // React hands on the Esc of a dialog opened from this one
    event.preventDefault()
    if (dismissible) onClose()
  }

  function handleNativeClose(event: SyntheticEvent<HTMLDialogElement>) {
    if (event.target !== event.currentTarget) return // nor is this the `close` of that one: both may close together
    const dialog = ref.current
    if (dialog?.open) return // reopened before this queued event arrived
    if (open) {
      // closed by the browser itself (a second Esc that cannot be cancelled)
      if (!dismissible) return dialog?.showModal()
      onClose()
    }
    onAfterClose?.()
    // What was decided here may have taken the button away that has opened it. A frame later: the page may know a better
    // place than its heading, the next row for instance, and finds it with its next render (`useRowFocus`, `useNextFocus`).
    const pressed = opener.current
    requestAnimationFrame(() => restoreFocus(pressed))
  }

  // A tap on the backdrop targets the <dialog> itself; the inner wrapper covers the whole box.
  function handlePointerDown(event: PointerEvent<HTMLDialogElement>) {
    pressOnBackdrop.current =
      event.target === event.currentTarget && performance.now() - shownAt.current > DOUBLE_TAP_MS
  }
  function handleClick(event: MouseEvent<HTMLDialogElement>) {
    const onBackdrop = pressOnBackdrop.current && event.target === event.currentTarget
    pressOnBackdrop.current = false
    if (onBackdrop && dismissible) onClose()
  }

  const describedBy = description ? descriptionId : undefined

  return (
    <dialog
      {...rest}
      ref={ref}
      aria-labelledby={titleId}
      aria-describedby={describedBy}
      data-size={size}
      data-presentation={presentation}
      onCancel={handleCancel}
      onClose={handleNativeClose}
      onPointerDown={handlePointerDown}
      onClick={handleClick}
      className={cn(
        BASE,
        SURFACE[presentation],
        WIDTH[presentation][width],
        // md: fit, not auto: between inset 0 and 0 an auto height fills the whole screen
        size === 'tall' && presentation === 'sheet' && 'h-[90dvh] md:h-fit',
        className,
      )}
    >
      {size === 'tall' ? (
        // Large text on a small phone: when the header, the footer and a readable body do not fit, all of it scrolls.
        // `relative`, on every part that scrolls: a visually hidden text in it would otherwise make the dialog itself
        // taller than the screen, and the focus could then scroll the header and the footer away.
        <div
          className={cn(
            'relative flex max-h-[90dvh] flex-col overflow-y-auto overscroll-contain',
            presentation === 'sheet' && 'h-full md:h-auto',
          )}
        >
          <div className="@container flex min-h-18 shrink-0 items-center gap-2 pt-5 pr-3 pb-2 pl-6 md:min-h-19 md:pt-6 md:pr-5 md:pl-8">
            <h2 id={titleId} className={cn('min-w-0 flex-1 text-heading', TITLE)}>
              {title}
            </h2>
            {dismissible && <IconButton glyph="close" label={t('close')} onClick={onClose} />}
          </div>
          <div
            ref={reading ? text : undefined}
            {...(reading && { tabIndex: 0, role: 'region', 'aria-labelledby': titleId, 'data-autofocus': true })}
            className={cn(
              'relative min-h-0 flex-1 overflow-y-auto px-6 md:px-8',
              presentation === 'sheet' && 'max-md:min-h-40',
              reading && 'focus-visible:-outline-offset-2',
              footer ? 'pb-4' : END[presentation],
            )}
          >
            {description && (
              <p id={describedBy} className="mb-3.5 text-body wrap-break-word text-muted">
                {description}
              </p>
            )}
            {children}
            {!footer && <SheetMessages open={open} className="mt-3.5" />}
          </div>
          {footer && (
            <div className={cn(FOOTER, 'shrink-0 border-t border-line px-6 pt-4 md:px-8', END[presentation])}>
              <SheetMessages open={open} className="mb-1" />
              {footer}
            </div>
          )}
        </div>
      ) : (
        <div
          className={cn(
            'relative flex max-h-[90dvh] flex-col gap-3.5 overflow-y-auto overscroll-contain px-6 pt-7 md:px-8 md:pt-8',
            END[presentation],
          )}
        >
          {art && <Art name={art} size={64} className="self-start" />}
          <div className="@container">
            <h2 id={titleId} className={cn('text-title', TITLE)}>
              {title}
            </h2>
          </div>
          {description && (
            <p id={describedBy} className="text-body wrap-break-word text-muted">
              {description}
            </p>
          )}
          {children}
          <SheetMessages open={open} />
          {footer && <div className={cn(FOOTER, 'mt-2.5')}>{footer}</div>}
        </div>
      )}
    </dialog>
  )
}
