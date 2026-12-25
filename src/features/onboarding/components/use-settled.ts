'use client'
import { useEffect, useState } from 'react'

export const DOUBLE_TAP_MS = 500

/**
 * False for half a second after `step` changes. The next question puts its buttons where the last one had them, so the
 * second tap of a double tap would answer it unseen; meanwhile they let the finger through. The keyboard is not held up.
 */
export function useSettled(step: number): boolean {
  const [settled, setSettled] = useState(step)
  useEffect(() => {
    const timer = setTimeout(() => setSettled(step), DOUBLE_TAP_MS)
    return () => clearTimeout(timer)
  }, [step])
  return settled === step
}
