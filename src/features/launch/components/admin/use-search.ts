'use client'
import { useRef, useState } from 'react'
import type { ActionResult } from '@/lib/errors'
import { useAct } from '@/lib/use-act'

type Found<Row> = { query: string; rows: Row[] }

/**
 * A search that asks a Server Action while somebody types, so that no name reaches an address. On a slow network answers
 * arrive late: only the one to the newest question is shown.
 */
export function useSearch<Row>(ask: (query: string) => Promise<ActionResult<Row[]>>, shortest = 1) {
  const [found, setFound] = useState<Found<Row> | null>(null)
  const newest = useRef('')
  const unanswered = useRef<string>(null)
  const [searching, act] = useAct()

  const show = (query: string, rows: Row[]) => {
    if (newest.current === query) setFound({ query, rows })
  }
  const search = (query: string) => {
    newest.current = query
    unanswered.current = null
    if (query.trim().length < shortest) return setFound(null)
    let answered = false
    const settled = act(() => ask(query), {
      onOk: (rows) => {
        answered = true
        show(query, rows)
      },
    })
    void settled.then(() => {
      if (!answered && newest.current === query) unanswered.current = query
    })
  }
  return {
    found,
    searching,
    search,
    /** For Enter: the field has already asked, so only a question that got no answer is asked once more. */
    again: (query: string) => {
      if (query === unanswered.current) search(query)
    },
    /** The same question once more and without a word, for rows that somebody else has changed */
    readAgain: async () => {
      if (!found) return
      const result = await ask(found.query).catch(() => null)
      if (result?.ok) show(found.query, result.data)
    },
    change: (next: (row: Row) => Row) => setFound((all) => all && { ...all, rows: all.rows.map(next) }),
  }
}
