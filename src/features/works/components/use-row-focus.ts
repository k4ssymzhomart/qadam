'use client'
import { useEffect, useRef, type FocusEvent } from 'react'

/** In a menu, a question or the preview that was opened from here. The list itself may stand in a sheet. */
const isAbove = (el: Element | null, list: Element) => {
  const layer = el?.closest('dialog, [role="menu"]')
  return layer != null && !layer.contains(list)
}
/** What the keyboard reaches in a row, without its menu */
const controlsOf = (row: Element) =>
  [...row.querySelectorAll<HTMLElement>('a[href], button')].filter((el) => !isAbove(el, row))

/**
 * Rows come, change and go under the keyboard. When the focused control is gone, the focus stays at its place in the
 * list; without rows it goes to the element with `fallbackId`. Spread the result on the list.
 */
export function useRowFocus<T extends HTMLElement>(fallbackId: string) {
  const list = useRef<T>(null)
  const last = useRef<{ row: Element; place: number; control: number } | null>(null)

  useEffect(() => {
    if (!last.current || document.activeElement !== document.body) return
    const { row, place, control } = last.current
    last.current = null
    const rows = [...(list.current?.children ?? [])]
    const next = row.isConnected ? row : (rows[place] ?? rows.at(-1))
    const controls = next ? controlsOf(next) : []
    const target = controls[control] ?? controls[0] ?? document.getElementById(fallbackId)
    target?.focus()
  }) // after every render: any of them may have taken the control away

  const onFocus = ({ target, currentTarget }: FocusEvent<T>) => {
    const place = [...currentTarget.children].findIndex((row) => row.contains(target))
    const row = currentTarget.children[place]
    const control = row ? controlsOf(row).indexOf(target) : -1
    if (row && control >= 0) last.current = { row, place, control }
  }
  // React does not report the blur of a control that it removes, so this is somebody who went on
  const onBlur = ({ target, relatedTarget, currentTarget }: FocusEvent<T>) => {
    const goesOn = target !== document.activeElement // otherwise the window has lost the focus and will give it back
    const comesBack = currentTarget.contains(relatedTarget) || isAbove(relatedTarget, currentTarget)
    if (goesOn && !comesBack) last.current = null
  }
  return { ref: list, onFocus, onBlur }
}
