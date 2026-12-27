// The onboarding draft on the device (`qadam:onb:v1`, P2 §6). Before the save it holds the answers; after a student's
// step 3 it holds only the optional steps still to offer. Sign-out clears it with every other `qadam:` key.
import { z } from 'zod'
import { subjects } from '@/config/subjects'
import { selfServiceRoles } from '@/lib/auth/routes'

export const DRAFT_KEY = 'qadam:onb:v1'

const Answers = z.object({
  v: z.literal(1),
  role: z.enum(selfServiceRoles),
  step: z.number().int().min(0).max(6),
  firstName: z.string().optional(),
  lastName: z.string().optional(),
  consent: z.boolean().optional(),
  schoolId: z.string().optional(),
  joinCode: z.string().optional(),
  grade: z.number().optional(),
  patronymic: z.string().optional(),
  displayName: z.string().optional(),
  /** The form of address step 2 proposed, to tell it from one the teacher wrote */
  suggested: z.string().optional(),
  subjects: z.array(z.enum(subjects)).optional(),
  inviteCode: z.string().optional(),
  position: z.string().optional(),
})
const Remaining = z.object({
  v: z.literal(1),
  phase: z.literal('after'),
  remaining: z.array(z.union([z.literal(4), z.literal(5), z.literal(6)])).min(1),
  /** The school code did not match; the code itself is not kept */
  codeWrong: z.boolean().optional(),
})
export type AnswersDraft = z.infer<typeof Answers>
export type RemainingDraft = z.infer<typeof Remaining>
export type Draft = AnswersDraft | RemainingDraft

export function parseDraft(raw: string | null): Draft | null {
  if (!raw) return null
  try {
    return z.union([Remaining, Answers]).safeParse(JSON.parse(raw)).data ?? null
  } catch {
    return null
  }
}

/** The stored draft as text: a stable snapshot for `useSyncExternalStore`. */
export function readDraft(): string | null {
  try {
    return localStorage.getItem(DRAFT_KEY)
  } catch {
    return null
  }
}

/**
 * /go asks none of the optional questions, so a launch account without interests gets them all, once on a device (P6-S21).
 * This stands in the place of its draft afterwards: a skipped question has been asked too.
 */
const ASKED = 'asked'
export const isUnasked = (raw: string | null, fromLaunch: boolean): boolean => fromLaunch && raw !== ASKED

export function writeDraft(draft: Draft | null, fromLaunch = false): void {
  try {
    if (draft) localStorage.setItem(DRAFT_KEY, JSON.stringify(draft))
    else if (fromLaunch) localStorage.setItem(DRAFT_KEY, ASKED)
    else localStorage.removeItem(DRAFT_KEY)
  } catch {
    /* storage blocked: the answers live as long as the page */
  }
}

/** The step to open. 0 is «Кто вы?»; a role's last step also means "everything answered, save again". */
export function firstUnanswered(draft: Draft | null): number {
  if (!draft) return 0
  if ('phase' in draft) return draft.remaining[0]!
  const named = Boolean(draft.firstName?.trim() && draft.lastName?.trim())
  switch (draft.role) {
    case 'student':
      if (!named || !draft.consent) return 1
      return draft.schoolId ? 3 : 2
    case 'teacher':
      if (!named || !draft.consent) return 1
      if (!draft.displayName?.trim()) return 2
      if (!draft.schoolId) return 3
      return draft.subjects ? 5 : 4
    case 'committee':
      if (!draft.inviteCode) return 1
      return named ? 3 : 2
  }
}

/** Committees only see grades 9–11, so step 6 (visibility) is theirs alone. */
export const lastStep = (grade: number): 5 | 6 => (grade >= 9 ? 6 : 5)

export const afterStep3 = (grade: number, codeWrong = false): RemainingDraft => ({
  v: 1,
  phase: 'after',
  remaining: lastStep(grade) === 6 ? [4, 5, 6] : [4, 5],
  ...(codeWrong && { codeWrong }),
})

/** On the device of a saved student: are there optional questions left? */
export const hasQuestionsLeft = (draft: Draft | null): boolean =>
  draft !== null && ('phase' in draft || draft.role === 'student')

/**
 * What to ask a saved student on this device, or null. The draft can still hold the answers of steps 1–3: they were
 * sent, but the reply was lost on the way.
 */
export function leftAfterSave(draft: Draft | null, saved: { grade: number; verified: boolean }): RemainingDraft | null {
  if (!draft || !hasQuestionsLeft(draft)) return null
  if (!('phase' in draft)) return afterStep3(saved.grade, Boolean(draft.joinCode) && !saved.verified)
  const remaining = draft.remaining.filter((step) => step <= lastStep(saved.grade)) // a teacher may have changed the grade
  return remaining.length ? { ...draft, remaining } : null
}

/** The draft without `step`, or null when nothing is left (the caller then removes the key). */
export function completeStep(draft: RemainingDraft, step: number): RemainingDraft | null {
  const remaining = draft.remaining.filter((s) => s !== step)
  return remaining.length ? { ...draft, remaining } : null
}
