'use client'
import { useState } from 'react'
import type { ReviewDecision } from '@/features/reviews/types'

type DraftValues = {
  decision: ReviewDecision
  /** The mark, by the name of its column */
  grade: number | null
  comment: string
  /** null: not touched. A decision then means no, «Отметить защиту» means yes */
  defended: boolean | null
  /** `YYYY-MM-DD`; null: not touched, so it is today */
  defendedOn: string | null
}

/**
 * What a teacher has filled in about one work. The screen keeps it and the panel shows it: closing the sheet, a refusal or
 * a turned tablet loses nothing. `dirty` is for `useLeaveGuard`.
 */
export function useReviewDraft(initialDecision: ReviewDecision = 'reviewed') {
  const empty: DraftValues = {
    decision: initialDecision,
    grade: null,
    comment: '',
    defended: null,
    defendedOn: null,
  }
  const [value, setValue] = useState(empty)
  const { grade, comment, defended, defendedOn } = value
  return {
    value,
    dirty: comment.trim() !== '' || [grade, defended, defendedOn].some((answer) => answer !== null),
    /** Also for the button that opens the panel: `change('decision', 'needs_revision')` */
    change: <Field extends keyof DraftValues>(field: Field, next: DraftValues[Field]) =>
      setValue((all) => ({ ...all, [field]: next })),
    clear: () => setValue(empty),
  }
}
export type ReviewDraft = ReturnType<typeof useReviewDraft>

/**
 * Puts a ready phrase on a line of its own, where the caret stands or, inside a word, after that word. Every character that
 * was typed stays. `caret`: the place after the phrase, for the next one.
 */
export function insertPhrase(text: string, phrase: string, at: number): { text: string; caret: number } {
  const inWord = /\S$/.test(text.slice(0, at))
  const passed = text.slice(at).match(inWord ? /^\S*[^\S\n]*/ : /^[^\S\n]*/)![0]
  const before = text.slice(0, at) + passed
  const after = text.slice(before.length)
  const start = before + (before && !before.endsWith('\n') ? '\n' : '') + phrase
  return { text: start + (after && !after.startsWith('\n') ? '\n' : '') + after, caret: start.length }
}
