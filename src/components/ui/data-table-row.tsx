'use client'
import { useEffect, useEffectEvent, useRef, type KeyboardEvent, type MouseEvent, type ReactNode } from 'react'
import { cn } from '@/lib/cn'

type SelectableRowProps = {
  id: string
  selected: boolean
  /** One row of the table is a tab stop; the arrow keys lead to the others. */
  tabStop: boolean
  onSelect: (id: string | null) => void
  className?: string
  children: ReactNode
  'data-testid'?: string
}

/** What has a press of its own in a row */
const OWN = 'a, button, input, label, select, textarea, summary, dialog'
const TYPING = 'input, textarea, select, [contenteditable="true"]'

/**
 * A row that shows its details beside the table (docs/02 §5.7.15): a click, Enter or Space selects it, ↑ and ↓ go to its
 * neighbours, and Esc closes the details and gives the focus back to it. The links in its cells keep working.
 */
export function SelectableRow({ id, selected, tabStop, onSelect, className, children, ...rest }: SelectableRowProps) {
  const row = useRef<HTMLTableRowElement>(null)

  const onEscape = useEffectEvent((event: globalThis.KeyboardEvent) => {
    if (event.key !== 'Escape' || event.defaultPrevented) return
    // Esc belongs to an open sheet or to a field first
    if (document.querySelector('dialog[open]') || (event.target instanceof Element && event.target.closest(TYPING)))
      return
    onSelect(null)
    row.current?.focus()
  })
  useEffect(() => {
    if (!selected) return
    document.addEventListener('keydown', onEscape)
    return () => document.removeEventListener('keydown', onEscape)
  }, [selected])

  function onClick({ target, currentTarget }: MouseEvent<HTMLTableRowElement>) {
    // React also hands on the clicks of a sheet that was opened from this row
    if (!(target instanceof Element) || !currentTarget.contains(target)) return
    if (target.closest(OWN) || window.getSelection()?.toString()) return
    onSelect(id)
  }

  function onKeyDown(event: KeyboardEvent<HTMLTableRowElement>) {
    if (event.target !== event.currentTarget) return
    if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault()
      onSelect(id)
      return
    }
    const next =
      event.key === 'ArrowDown'
        ? event.currentTarget.nextElementSibling
        : event.key === 'ArrowUp'
          ? event.currentTarget.previousElementSibling
          : null
    if (!(next instanceof HTMLElement)) return
    event.preventDefault()
    next.focus()
  }

  return (
    <tr
      ref={row}
      data-id={id}
      aria-selected={selected}
      tabIndex={tabStop ? 0 : -1}
      onClick={onClick}
      onKeyDown={onKeyDown}
      className={cn('cursor-pointer focus-visible:-outline-offset-2', className)}
      {...rest}
    >
      {children}
    </tr>
  )
}
