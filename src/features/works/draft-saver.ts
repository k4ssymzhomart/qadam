// The draft of a work while somebody types in it (P4-S1): one save at a time, the newest values win, and what could not be
// saved stays on the page and on the device until it is. Others may have the same draft open (P4-S15), so a save says which
// version of it this page has seen; when there is a newer one, nothing is written and the page puts both together first.
// This is no React state, because a save goes on between two renders and after the page has gone; `useWorkDraft` shows what
// `getSnapshot` says.
import type { FormError } from '@/features/admin/types'
import type { ActionResult, AppError } from '@/lib/errors'
import {
  changedFields,
  copyKey,
  DRAFT_FIELDS,
  forgetCopy,
  keepReviewer,
  pickFields,
  readCopy,
  readReviewer,
  writeCopy,
  type CopyOf,
  type DraftField,
  type DraftValues,
} from './draft-copy'
import { mergeDraft, type Asked, type DraftText } from './draft-merge'
import { fieldErrors, type FieldErrors } from './field-errors'
import { DRAFT_CHANGED, workDraftSchema, type WorkDraftInput } from './schemas'

export const AUTOSAVE_MS = 5000
/** Leaving a field saves too, a moment later: the ✕ pressed next must still find the question open whether to save */
export const BLUR_MS = 300
/** After that the page stops waiting for an answer. It is still taken when it comes. */
export const PATIENCE_MS = 20_000
export const RETRY_MS = [5_000, 15_000, 30_000, 60_000]
/** How often a save begins again at once because somebody else was faster */
export const ROUNDS = 5
/** As many as the action takes */
const LOST_MAX = 20
const SENT_MAX = 10
const SAVE_FAILED = 'projects.builder.saveFailed'

export type DraftState = {
  /** null until the draft is in the database */
  id: string | null
  /** `updated_at` of the row that this page has seen, null without one */
  version: string | null
  /** What the page shows */
  values: DraftValues
  /** The other text of every field that somebody else has changed too: it waits until `settle` says which one stays */
  asked: Asked
  /** Something of it is not in the database */
  dirty: boolean
  /** `failed` is tried again by itself; `refused` only after a change, because `refusal` would be the same */
  save: 'idle' | 'saving' | 'saved' | 'failed' | 'refused'
  refusal: AppError | null
}
type SaveInput = WorkDraftInput & { lostTitles?: string[] }
/** `newer`: nothing was written, because the draft is no longer the version that the page has seen; this is what it has */
export type SavedDraft = { id: string; version: string; newer?: DraftValues }
export type SaveDraft = (input: SaveInput) => Promise<ActionResult<SavedDraft>>
export type DraftStart = Pick<DraftState, 'version' | 'values'> & CopyOf

const CHOOSE: Record<DraftText, string> = {
  title: 'projects.builder.chooseTitle',
  description: 'projects.builder.chooseDescription',
}
export const askedFields = (asked: Asked): FieldErrors =>
  Object.fromEntries(
    (Object.keys(CHOOSE) as DraftText[])
      .filter((field) => asked[field] !== undefined)
      .map((field) => [field, { key: CHOOSE[field] }]),
  )
/**
 * The fields that are not saved: the server refuses a save as a whole because of one that is wrong, and of two texts nobody
 * but a person can tell which one stays.
 */
export const waitingFields = ({ values, asked }: Pick<DraftState, 'values' | 'asked'>): FieldErrors => {
  const checked = workDraftSchema.safeParse(values)
  return { ...(checked.success ? {} : fieldErrors(checked.error)), ...askedFields(asked) }
}

/** Both picked by `pickFields`, so their fields have the same order */
const isEqual = (a: Partial<DraftValues>, b: Partial<DraftValues>) => JSON.stringify(a) === JSON.stringify(b)

export function createDraftSaver({ viewerId, hackathonId, ...start }: DraftStart, save: SaveDraft) {
  const of = (id: string | null): CopyOf => ({ viewerId, id, hackathonId })
  const keyOf = (id: string | null) => copyKey(of(id))
  const kept = readCopy(keyOf(start.id))
  /** The teacher who was picked before this visit */
  const picked = readReviewer(of(start.id))
  let { sent, lost } = kept
  /**
   * What the database had when this page heard from it last. Where somebody has to decide, it stays what both have begun
   * with, so that the question is still there after a reload.
   */
  let saved: DraftValues = { ...start.values, ...kept.base }
  /** Puts together what the database has now and what the page shows */
  const merge = (theirs: DraftValues, mine: DraftValues) => {
    const { values, asked } = mergeDraft({ base: saved, sent, mine, theirs })
    saved = { ...theirs, ...pickFields(saved, Object.keys(asked) as DraftText[]) }
    return { values, asked }
  }

  // The type alone is no work yet: nobody has to be asked about it
  const unsaved = ({ id, values }: Pick<DraftState, 'id' | 'values'>) =>
    changedFields([saved, ...sent], values).some((field) => id !== null || field !== 'type')
  const opening = { ...start, ...merge(start.values, { ...saved, ...kept.typed }) }
  let state: DraftState = { ...opening, dirty: unsaved(opening), save: 'idle', refusal: null }

  const listeners = new Set<() => void>()
  const set = (change: Partial<Omit<DraftState, 'dirty'>>) => {
    const next = { ...state, ...change }
    state = { ...next, dirty: unsaved(next) }
    listeners.forEach((listener) => listener())
  }

  /** «Выйти без сохранения» */
  let dropped = false
  const keep = () => {
    if (!dropped) writeCopy(keyOf(state.id), { saved, sent, values: state.values, lost })
  }

  // When --------------------------------------------------------------------------------------------------------------

  /** A draft begins with «Далее» and never by itself */
  let begun = start.id !== null
  /** Before the page is there, while it asks whether to save, and once it has gone */
  let asleep = true
  const now = () => {
    if (begun && !asleep && state.dirty) void flush()
  }
  let timer: ReturnType<typeof setTimeout> | undefined
  const stop = () => {
    clearTimeout(timer)
    timer = undefined
  }
  const later = (ms: number) => {
    stop()
    timer = setTimeout(() => {
      timer = undefined
      now()
    }, ms)
  }

  let running: Promise<boolean> | null = null
  /**
   * Saves now what can be saved, after the save that is running. Answers the id of the draft, or null when there is none or
   * the save did not succeed; `save` and `refusal` say why. What `waitingFields` names stays `dirty`. With `look` it asks for
   * a newer version also when there is nothing to save.
   */
  async function flush(look = false): Promise<string | null> {
    stop()
    begun = true
    while (running) await running
    const { id, version } = state
    const next = payload() ?? (look && id && version ? { id, version } : null)
    if (!next) return state.id
    running = rounds(next).finally(() => (running = null))
    return (await running) ? state.id : null
  }

  // What --------------------------------------------------------------------------------------------------------------

  /** Only what has changed: a field that is not sent keeps what a teammate has written there. */
  function payload(): SaveInput | null {
    const { id, version, values } = state
    if (dropped) return null
    const waiting = waitingFields(state)
    if (!id && (waiting.type || waiting.title)) return null
    const fields = (id ? changedFields([saved, ...sent], values) : DRAFT_FIELDS).filter((field) => !waiting[field])
    if (fields.length === 0) return null
    const picked = pickFields(values, fields)
    if (id) return { ...picked, id, version }
    return { ...picked, hackathonId, ...(lost.length > 0 && { lostTitles: lost.slice(-LOST_MAX) }) }
  }

  /** Whoever saves at the same time may be faster: then it begins again with what they have written. */
  async function rounds(first: SaveInput): Promise<boolean> {
    let next: SaveInput | null = first
    for (let left = ROUNDS; next && left > 0; left--) {
      const answer = await send(next)
      if (answer !== 'newer') return answer === 'saved'
      next = payload()
    }
    if (next) return fail()
    set({ save: 'saved' })
    return true
  }

  /** How many saves in a row have failed */
  let failures = 0
  const fail = () => {
    set({ save: 'failed' })
    later(RETRY_MS[Math.min(failures, RETRY_MS.length - 1)]!)
    failures += 1
    return false
  }
  /** Ends the wait for the answer that is on its way */
  let giveUp = () => {}
  async function send(input: SaveInput): Promise<'saved' | 'newer' | 'failed'> {
    const { values } = state
    const creating = !state.id
    const fields = DRAFT_FIELDS.filter((field) => field in input)
    const mine = pickFields(values, fields)
    // Before there is an answer: a page that is reloaded now finds the draft by its title, or knows the text as its own
    if (creating) lost = [...lost, values.title]
    else if (fields.length > 0 && !sent.some((one) => isEqual(one, mine))) sent = [...sent, mine].slice(-SENT_MAX)
    keep()
    set({ save: 'saving', refusal: null })
    let patience: ReturnType<typeof setTimeout> | undefined
    const answer = await Promise.race([
      save(input).then(
        (answer) => {
          if (answer.ok && !answer.data.newer) {
            take(answer.data, mine)
            if (state.dirty && !timer) later(AUTOSAVE_MS)
          }
          return answer
        },
        () => null,
      ),
      new Promise<null>((resolve) => {
        giveUp = () => resolve(null)
        patience = setTimeout(giveUp, PATIENCE_MS)
      }),
    ])
    clearTimeout(patience)

    if (answer?.ok) {
      failures = 0
      const { newer, version } = answer.data
      if (newer) {
        const merged = merge(newer, state.values)
        sent = [] // each was written on an older version: none can still arrive
        set({ ...merged, version })
        keep()
        return 'newer'
      }
      set({ save: 'saved' })
      return 'saved'
    }
    // «errors.generic» may also stand for a row that was written
    if (answer && answer.error.key !== 'errors.generic') {
      if (creating) lost = lost.slice(0, -1)
      else sent = sent.filter((one) => one !== mine)
      set({ save: 'refused', refusal: answer.error })
      keep()
      return 'failed'
    }
    fail()
    return 'failed'
  }

  function take(row: SavedDraft, fields: Partial<DraftValues>) {
    if (state.version !== null && row.version <= state.version) return // it took longer than the answer to a later save
    saved = { ...saved, ...fields }
    sent = []
    lost = []
    const isNew = state.id === null
    set({ id: state.id ?? row.id, version: row.version })
    if (isNew) {
      forgetCopy(keyOf(null))
      const teacher = readReviewer(of(null))
      if (teacher) keepReviewer(of(row.id), teacher)
      keepReviewer(of(null), null)
    }
    keep()
    // Nobody was waiting for this answer any more
    if (state.save === 'failed' && !state.dirty) set({ save: 'saved' })
  }

  return {
    subscribe: (listener: () => void) => {
      listeners.add(listener)
      return () => void listeners.delete(listener)
    },
    getSnapshot: () => state,
    change(values: Partial<DraftValues>) {
      set({ values: { ...state.values, ...values } })
      keep()
      later(AUTOSAVE_MS)
    },
    /** Which of the two texts stays */
    settle(field: DraftText, stays: 'mine' | 'theirs') {
      const { [field]: theirs, ...asked } = state.asked
      if (theirs === undefined) return
      saved = { ...saved, [field]: theirs }
      set({ asked, ...(stays === 'theirs' && { values: { ...state.values, [field]: theirs } }) })
      keep()
      later(BLUR_MS)
    },
    /** A field was left. */
    soon: () => later(BLUR_MS),
    /** The page goes out of sight, and a phone may close it there. */
    now,
    flush: () => flush(),
    /**
     * Sends the work to a teacher or to a hackathon. The server looks at what is in the database: so everything is saved
     * first, and nothing goes that whoever sends it has not seen. `shown`: the fields that the page has; whatever waits in
     * another one, from the editor on this device, can wait on.
     */
    async submit<T>(
      action: (draft: { workId: string; version: string }) => Promise<ActionResult<T>>,
      shown: readonly DraftField[] = DRAFT_FIELDS,
    ): Promise<ActionResult<T>> {
      const seen = pickFields(state.values, shown)
      const unsaved = () => ({ ok: false as const, error: state.refusal ?? { key: SAVE_FAILED } })
      for (let left = ROUNDS; ; left--) {
        const workId = await flush()
        if (!workId) return unsaved()
        const waiting = waitingFields(state)
        const [wrong, ...more] = shown.flatMap((field) => (waiting[field] ? [{ ...waiting[field], field }] : []))
        if (wrong) return { ok: false, error: { ...wrong, ...(more.length > 0 && { more }) } as FormError }
        if (changedFields([seen], state.values).length > 0) return { ok: false, error: { key: DRAFT_CHANGED } }

        const answer = await action({ workId, version: state.version! })
        if (answer.ok) keepReviewer(of(workId), null) // from now on the database knows the teacher
        if (answer.ok || answer.error.key !== DRAFT_CHANGED || left === 0) return answer
        // It may be the cover, or something that this page has done itself: only what is new on it has to be looked at
        if (!(await flush(true))) return unsaved()
      }
    },
    /** The line is gone: the answer will hardly come, so the page says at once that nothing is saved. */
    offline: () => giveUp(),
    /** The line is back. */
    retry() {
      if (state.save === 'failed') now()
    },
    /** While the page asks «Сохранить черновик?» nothing is saved by itself: the answer may be no. */
    hold(on: boolean) {
      asleep = on
      later(AUTOSAVE_MS)
    },
    /** «Выйти без сохранения»: the draft stays as it was saved last, and its teacher as before this visit. */
    drop() {
      dropped = true
      asleep = true
      stop()
      forgetCopy(keyOf(state.id))
      keepReviewer(of(state.id), picked)
    },
    open() {
      asleep = false
      later(AUTOSAVE_MS) // what was typed before a reload
    },
    /** The page has gone: what is left is saved once more, and it stays on the device until the answer. */
    close() {
      now()
      asleep = true
      stop()
    },
  }
}
