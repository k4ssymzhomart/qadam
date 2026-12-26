// Where somebody is in the builder of a work, as its address says it: a reload opens the same step of the same draft, and the
// back button of the browser goes one step back. Pure: no history here.
//
// All of it stands after the `#`. The router keeps one page for every search string, so a step in `?…` would make it ask the
// server while somebody only turns a page, and after a reload it would wait for a page that never comes.
import type { DraftState } from './draft-saver'

export const BUILDER_STEPS = ['type', 'text', 'subject', 'files', 'team', 'privacy', 'check'] as const
export type BuilderStep = (typeof BUILDER_STEPS)[number]
export type BuilderPlace = {
  step: BuilderStep
  /** «Изменить» on this step has led here, so «Далее» leads back to it */
  from: BuilderStep | null
}

/** The server needs the draft in the search: `/projects/new?draft=<id>` */
export const BUILDER_PATH = '/projects/new'
const stepOf = (text: unknown) => BUILDER_STEPS.find((step) => step === text)
export const stepNumber = (step: BuilderStep): number => BUILDER_STEPS.indexOf(step) + 1

export function placeHash({ step, from }: BuilderPlace, draft: string | null): string {
  if (!draft && step === 'type') return ''
  return `#${new URLSearchParams({ ...(draft && { draft }), step, ...(from && { from }) })}`
}
export function readPlace(hash: string): BuilderPlace & { draft: string | null } {
  const params = new URLSearchParams(hash.slice(1))
  return {
    draft: params.get('draft'),
    step: stepOf(params.get('step')) ?? 'type',
    from: stepOf(params.get('from')) ?? null,
  }
}

/** Before there is a draft only its first two steps are open, and the second one only after the first. */
export function openPlace(
  { step, from }: BuilderPlace,
  { id, values }: Pick<DraftState, 'id' | 'values'>,
): BuilderPlace {
  if (id) return { step, from }
  return { step: step === 'type' || !values.type ? 'type' : 'text', from: null }
}

/** null: after the last step comes the sheet, and there is nothing before the first one */
export const nextStep = ({ step, from }: BuilderPlace): BuilderStep | null =>
  from ?? BUILDER_STEPS[BUILDER_STEPS.indexOf(step) + 1] ?? null
export const stepBefore = ({ step, from }: BuilderPlace): BuilderStep | null =>
  from ?? BUILDER_STEPS[BUILDER_STEPS.indexOf(step) - 1] ?? null
