'use client'
import { useEffect, useEffectEvent } from 'react'

/** Where letters are written, or another answer is being given */
const FIELD = 'input:not([type="radio"]), textarea, select, form, [contenteditable]'
const LAYER = 'dialog[open], [aria-haspopup="menu"][aria-expanded="true"]'

/** The same two keys with every layout: with Russian or Kazakh letters they write «о» and «л». */
const letterOf = ({ key, code }: KeyboardEvent) => (/^[a-z]$/i.test(key) ? key : code.replace(/^Key/, '')).toLowerCase()

/** J: the next work of the queue, K: the one before (docs/02 §6.8). Nothing happens in a form, over a sheet or in a menu. */
export function useReviewKeys(move: (by: 1 | -1) => void) {
  const press = useEffectEvent((event: KeyboardEvent) => {
    if (event.ctrlKey || event.metaKey || event.altKey || event.repeat || event.isComposing) return
    const letter = letterOf(event)
    if ((letter !== 'j' && letter !== 'k') || event.defaultPrevented) return
    if (event.target instanceof Element && event.target.closest(FIELD)) return
    if (document.querySelector(LAYER)) return
    move(letter === 'j' ? 1 : -1)
  })
  useEffect(() => {
    const listen = (event: KeyboardEvent) => press(event)
    window.addEventListener('keydown', listen)
    return () => window.removeEventListener('keydown', listen)
  }, [])
}
