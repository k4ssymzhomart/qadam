/** Why a proposal goes back to the student (P3-S9); texts in `teacher.initiatives.reasons` */
export const RETURN_REASONS = ['adult', 'place', 'details', 'lessons'] as const
export type ReturnReason = (typeof RETURN_REASONS)[number]

/** «Мало деталей. Напиши, что взять с собой»: one text out of the chips and the comment. */
export const joinReasons = (parts: readonly string[]) =>
  parts
    .map((part) => part.trim())
    .filter(Boolean)
    .join('. ')
