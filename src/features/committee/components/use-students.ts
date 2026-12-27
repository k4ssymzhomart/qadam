'use client'
import { useEffect, useState } from 'react'
import { useAct } from '@/lib/use-act'
import { loadMoreStudents } from '../actions'
import type { CommitteeQuery, StudentCardItem, StudentsPage } from '../types'

type Shown = {
  page: StudentsPage
  items: StudentCardItem[]
  /** Where «Показать ещё» goes on */
  next: number | null
  /** Whose details stand beside the table */
  selected: string | null
}

/**
 * What has become of an answer of the server. Back shows the very same answer once more, from the memory of the router: the
 * students that were added to it are there again, and the page finds its place.
 */
const memory = new WeakMap<StudentsPage, Shown>()
const begin = (page: StudentsPage): Shown =>
  memory.get(page) ?? { page, items: page.items, next: page.next, selected: null }

export function useStudents(page: StudentsPage, query: CommitteeQuery) {
  const [state, setState] = useState(() => begin(page))
  const shown = state.page === page ? state : begin(page)
  if (state.page !== page) setState(shown)
  useEffect(() => void memory.set(state.page, state), [state])

  const [loading, act] = useAct()
  const more = () => {
    if (loading) return
    void act(() => loadMoreStudents({ query, offset: shown.next }), {
      onOk: (data) =>
        setState((now) => {
          if (now.page !== page) return now // another search has begun
          // Somebody new may have pushed a student over the border of two pages: nobody stands here twice.
          const known = new Set(now.items.map(({ id }) => id))
          return { ...now, items: [...now.items, ...data.items.filter(({ id }) => !known.has(id))], next: data.next }
        }),
    })
  }
  return {
    items: shown.items,
    next: shown.next,
    selected: shown.items.find(({ id }) => id === shown.selected) ?? null,
    select: (id: string | null) => setState((now) => ({ ...now, selected: id })),
    loading,
    more,
  }
}
