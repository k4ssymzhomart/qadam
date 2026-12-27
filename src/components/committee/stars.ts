'use client'
// The stars of this visit. Back shows a list, or the page of a student, as it was when it was left: without this, a star
// given on the way would be missing there until the page is loaded again.
import { useLayoutEffect, useSyncExternalStore } from 'react'

type Star = {
  on: boolean
  tap: number
  /** What was written about the student when the star was taken off */
  note?: string
}

let owner = ''
let taps = 0
const stars = new Map<string, Star>()
const listeners = new Set<() => void>()
const tell = () => listeners.forEach((changed) => changed())
const subscribe = (changed: () => void) => {
  listeners.add(changed)
  return () => void listeners.delete(changed)
}

/** The server has agreed. */
export function keepStar(studentId: string, on: boolean, note?: string): void {
  stars.set(studentId, { on, tap: (taps += 1), note })
  tell()
}

/** A moment of the visit, for `starsSince` */
export const starsNow = (): number => taps
/** What was agreed after that moment: a list that was made then does not know it. */
export const starsSince = (moment: number): { studentId: string; on: boolean }[] =>
  [...stars].flatMap(([studentId, { on, tap }]) => (tap > moment ? [{ studentId, on }] : []))

/** What was last agreed for this student during the visit, another object after every tap; undefined without a tap */
export const useKeptStar = (studentId: string): Star | undefined =>
  useSyncExternalStore(
    subscribe,
    () => stars.get(studentId),
    () => undefined,
  )

/** Whoever signs in next in this very page (a sign-out loads another one) starts without the stars of the last person. */
export function StarsOwner({ viewerId }: { viewerId: string }) {
  useLayoutEffect(() => {
    if (owner === viewerId) return
    owner = viewerId
    stars.clear()
    tell()
  }, [viewerId])
  return null
}
