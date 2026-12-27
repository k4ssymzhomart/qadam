'use client'

import { useTranslations } from 'next-intl'
import {
  cloneElement,
  useEffect,
  useId,
  useRef,
  useState,
  useSyncExternalStore,
  type ComponentPropsWithoutRef,
  type KeyboardEvent,
  type MouseEvent,
  type ReactElement,
  type ReactNode,
} from 'react'
import { cn } from '@/lib/cn'
import { Button } from './button'
import { Glyph } from './glyph'
import { Sheet } from './sheet'

export type MenuItem = {
  key: string
  label: string
  onSelect: () => void
  /** Set on every item of a picker (sort, language): items become `menuitemradio` and the chosen one gets a check. */
  selected?: boolean
  /** Language of the label, e.g. `kk` on the Kazakh language name. */
  lang?: string
  /** Second line in the interface language. */
  description?: string
  /** data-testid of the item (e.g. `lang-option-kk`). */
  testId?: string
}

/** Spread these onto the trigger control (`IconButton`, `Button` or a plain button). */
export type MenuTriggerProps = {
  id: string
  'aria-haspopup': 'menu' | 'dialog'
  'aria-expanded': boolean
  'aria-controls': string | undefined
  onClick: (event: MouseEvent<HTMLElement>) => void
  onKeyDown: (event: KeyboardEvent<HTMLElement>) => void
}

type MenuProps = Omit<ComponentPropsWithoutRef<'div'>, 'children'> & {
  /** Names the menu (and titles the sheet below 768 px). */
  label: string
  items: MenuItem[]
  /** A render prop that receives the trigger props, or an element they are cloned onto. */
  trigger: ((props: MenuTriggerProps) => ReactNode) | ReactElement<Partial<MenuTriggerProps>>
  /** Popover side and alignment relative to the trigger (desktop only). */
  side?: 'bottom' | 'top' | 'right'
  align?: 'start' | 'end'
}

const DESKTOP = '(min-width: 48rem)' // --breakpoint-md
const TYPEAHEAD_MS = 500

const POSITION = {
  bottom: { start: 'top-full left-0 mt-2', end: 'top-full right-0 mt-2' },
  top: { start: 'bottom-full left-0 mb-2', end: 'bottom-full right-0 mb-2' },
  right: { start: 'top-0 left-full ml-2', end: 'bottom-0 left-full ml-2' },
} as const
const ITEM = {
  popover:
    'flex min-h-11 w-full shrink-0 items-center gap-3 rounded-tile px-3 py-2.5 text-start text-body text-ink hover:bg-mist',
  sheet:
    'flex min-h-14 w-full items-center gap-3.5 rounded-field px-3 py-2 text-start text-body text-ink hover:bg-mist',
} as const

function subscribeDesktop(onChange: () => void) {
  if (typeof window.matchMedia !== 'function') return () => {}
  const query = window.matchMedia(DESKTOP)
  query.addEventListener?.('change', onChange)
  return () => query.removeEventListener?.('change', onChange)
}
const isDesktopNow = () => typeof window.matchMedia === 'function' && window.matchMedia(DESKTOP).matches
const isDesktopOnServer = () => false

const itemsIn = (menu: HTMLElement | null) =>
  Array.from(menu?.querySelectorAll<HTMLElement>('[role="menuitem"], [role="menuitemradio"]') ?? [])

/**
 * Menu (docs/02 §5.4.4): a popover from 768 px (white, `rounded-option`, `shadow-popover`; arrow keys, Home/End,
 * Esc and typeahead) and a `Sheet` of rows below 768 px. Focus returns to the trigger; an item's `onSelect` runs
 * once the menu has closed, so a sheet it opens returns focus to the trigger too.
 */
export function Menu({ label, items, trigger, side = 'bottom', align = 'end', className, ...rest }: MenuProps) {
  const t = useTranslations('ui')
  const id = useId()
  const triggerId = `${id}-trigger`
  const menuId = `${id}-menu`
  const isDesktop = useSyncExternalStore(subscribeDesktop, isDesktopNow, isDesktopOnServer)
  // null = closed; otherwise which item takes focus when the popover opens
  const [openWith, setOpenWith] = useState<'first' | 'last' | null>(null)
  const rootRef = useRef<HTMLDivElement>(null)
  const menuRef = useRef<HTMLDivElement>(null)
  const pendingSelect = useRef<(() => void) | null>(null)
  const typed = useRef('')
  const typedTimer = useRef<number | undefined>(undefined)

  const open = openWith !== null
  const popover = open && isDesktop
  const close = () => setOpenWith(null)
  const picker = items.some((item) => item.selected !== undefined)

  // Desktop: focus the chosen item (else the first, or the last after ArrowUp) when the popover opens
  useEffect(() => {
    if (!popover) return
    const list = itemsIn(menuRef.current)
    const chosen = list.find((el) => el.getAttribute('aria-checked') === 'true')
    const target = openWith === 'last' ? list.at(-1) : (chosen ?? list[0])
    target?.focus()
  }, [popover, openWith])

  // Desktop: a press outside closes the popover
  useEffect(() => {
    if (!popover) return
    const onPointerDown = (event: Event) => {
      if (!rootRef.current?.contains(event.target as Node)) setOpenWith(null)
    }
    document.addEventListener('pointerdown', onPointerDown)
    return () => document.removeEventListener('pointerdown', onPointerDown)
  }, [popover])

  const focusTrigger = () => document.getElementById(triggerId)?.focus()

  function select(item: MenuItem) {
    close()
    if (isDesktop) {
      focusTrigger()
      item.onSelect()
    } else {
      pendingSelect.current = item.onSelect // runs in onAfterClose, when focus is back on the trigger
    }
  }

  function runPendingSelect() {
    const run = pendingSelect.current
    pendingSelect.current = null
    run?.()
  }

  function typeahead(key: string, list: HTMLElement[], index: number) {
    window.clearTimeout(typedTimer.current)
    typedTimer.current = window.setTimeout(() => {
      typed.current = ''
    }, TYPEAHEAD_MS)
    const query = (typed.current + key).toLocaleLowerCase()
    typed.current = query
    // one letter typed again and again cycles through the items that start with it
    const needle = [...query].every((char) => char === query[0]) ? query.slice(0, 1) : query
    const ordered = [...list.slice(index + 1), ...list.slice(0, index + 1)]
    ordered.find((el) => (el.dataset.label ?? '').toLocaleLowerCase().startsWith(needle))?.focus()
  }

  function onMenuKeyDown(event: KeyboardEvent<HTMLDivElement>) {
    const list = itemsIn(menuRef.current)
    const index = list.indexOf(document.activeElement as HTMLElement)
    const moveTo = (next: number) => {
      event.preventDefault()
      list[(next + list.length) % list.length]?.focus()
    }
    switch (event.key) {
      case 'ArrowDown':
        return moveTo(index + 1)
      case 'ArrowUp':
        return moveTo(index < 0 ? list.length - 1 : index - 1)
      case 'Home':
        return moveTo(0)
      case 'End':
        return moveTo(list.length - 1)
      case 'Escape':
        if (!popover) return // the sheet's own cancel event closes it
        event.preventDefault()
        close()
        focusTrigger()
        return
      case 'Tab':
        if (popover) close()
        return
      default:
        if (event.key.length === 1 && event.key !== ' ' && !event.ctrlKey && !event.metaKey && !event.altKey) {
          typeahead(event.key, list, index)
        }
    }
  }

  const triggerProps: MenuTriggerProps = {
    id: triggerId,
    'aria-haspopup': isDesktop ? 'menu' : 'dialog',
    'aria-expanded': open,
    'aria-controls': popover ? menuId : undefined,
    onClick: () => setOpenWith(open ? null : 'first'),
    onKeyDown: (event) => {
      if (event.key !== 'ArrowDown' && event.key !== 'ArrowUp') return
      event.preventDefault()
      setOpenWith(event.key === 'ArrowUp' ? 'last' : 'first')
    },
  }

  const renderItems = (variant: 'popover' | 'sheet') => {
    const chosen = items.findIndex((item) => item.selected)
    return items.map((item, index) => (
      <button
        key={item.key}
        type="button"
        role={picker ? 'menuitemradio' : 'menuitem'}
        aria-checked={picker ? Boolean(item.selected) : undefined}
        tabIndex={variant === 'popover' ? -1 : 0}
        data-label={item.label}
        data-testid={item.testId}
        data-autofocus={variant === 'sheet' && index === Math.max(chosen, 0) ? '' : undefined}
        onClick={() => select(item)}
        className={ITEM[variant]}
      >
        <span className="flex min-w-0 flex-1 flex-col">
          <span lang={item.lang}>{item.label}</span>
          {item.description && <span className="text-small text-muted">{item.description}</span>}
        </span>
        {item.selected && <Glyph name="check" size={20} className="shrink-0 text-violet" />}
      </button>
    ))
  }

  return (
    <div ref={rootRef} className={cn('relative inline-flex', className)} {...rest}>
      {typeof trigger === 'function' ? trigger(triggerProps) : cloneElement(trigger, triggerProps)}
      {popover && (
        <div
          ref={menuRef}
          id={menuId}
          role="menu"
          aria-label={label}
          onKeyDown={onMenuKeyDown}
          className={cn(
            'absolute z-(--z-popover) flex w-max max-w-80 min-w-56 flex-col rounded-option bg-white p-2 shadow-popover motion-safe:animate-fade-in',
            'max-h-[70dvh] overflow-y-auto overscroll-contain', // under a sticky header the page cannot scroll to the rest
            '[--focus:var(--color-violet)]', // white itself, also where the button stands on violet
            POSITION[side][align],
          )}
        >
          {renderItems('popover')}
        </div>
      )}
      {!isDesktop && (
        <Sheet
          open={open}
          onClose={close}
          onAfterClose={runPendingSelect}
          title={label}
          footer={
            <Button variant="ghost" block onClick={close}>
              {t('cancel')}
            </Button>
          }
        >
          <div ref={menuRef} role="menu" aria-label={label} onKeyDown={onMenuKeyDown} className="-mx-3 flex flex-col">
            {renderItems('sheet')}
          </div>
        </Sheet>
      )}
    </div>
  )
}
