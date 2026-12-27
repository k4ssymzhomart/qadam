'use client'
import { useRouter } from 'next/navigation'
import { useEffect, useState } from 'react'
import { starsNow, starsSince } from '@/components/committee/stars'
import type { StudentCardItem } from '../types'

type Shown = { students: StudentCardItem[]; items: StudentCardItem[] }

/** What has become of an answer of the server, and when it was last on the screen. Back shows the very same answer again. */
const memory = new WeakMap<StudentCardItem[], { items: StudentCardItem[]; moment: number }>()

function begin(students: StudentCardItem[]): Shown {
  const left = memory.get(students)
  if (!left) return { students, items: students }
  const gone = new Set(starsSince(left.moment).flatMap(({ studentId, on }) => (on ? [] : [studentId])))
  return { students, items: left.items.filter(({ id }) => !gone.has(id)) }
}

/**
 * The list on the screen. What the server has agreed to is changed here and not by a refresh: that one could arrive on the
 * page of a student, and it empties the memory of the router; either way the student would read of one more view.
 */
export function useShortlist(students: StudentCardItem[]) {
  const router = useRouter()
  const [state, setState] = useState(() => begin(students))
  const shown = state.students === students ? state : begin(students)
  if (state !== shown) setState(shown)

  // Only somebody who was starred elsewhere since then is worth another question: their card is not here.
  useEffect(() => {
    const left = memory.get(students)
    if (left && starsSince(left.moment).some((star) => star.on && !left.items.some(({ id }) => id === star.studentId)))
      router.refresh()
  }, [students, router])
  useEffect(() => {
    const keep = () => void memory.set(state.students, { items: state.items, moment: starsNow() })
    keep()
    return keep // a star of this very page is no news to it
  }, [state])

  const update = (next: (items: StudentCardItem[]) => StudentCardItem[]) =>
    setState((now) => ({ ...now, items: next(now.items) }))
  return {
    items: shown.items,
    remove: (id: string) => update((list) => list.filter((one) => one.id !== id)),
    putBack: (student: StudentCardItem, place: number) =>
      update((list) => (list.some(({ id }) => id === student.id) ? list : list.toSpliced(place, 0, student))),
    change: (id: string, note: string | null) =>
      update((list) => list.map((one) => (one.id === id ? { ...one, note } : one))),
  }
}
