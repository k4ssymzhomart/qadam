'use client'
import { useState } from 'react'

/**
 * A sheet about one thing at a time: `show(x)`, then render it while `value` is set and spread `sheet` on it. The value
 * outlives the exit motion, so the native dialog closes properly and the focus returns to what opened it.
 */
export function useSheet<T>(initial: T | null = null) {
  const [value, setValue] = useState<T | null>(initial)
  const [open, setOpen] = useState(initial !== null)
  return {
    value,
    show: (next: T) => {
      setValue(next)
      setOpen(true)
    },
    /** For what is chosen inside: a field that hands in its last word while the sheet closes does not open it again. */
    change: (next: T) => setValue((now) => (now === null ? null : next)),
    close: () => setOpen(false),
    sheet: { open, onClose: () => setOpen(false), onAfterClose: () => setValue(null) },
  }
}
export type SheetState = ReturnType<typeof useSheet<unknown>>['sheet']
