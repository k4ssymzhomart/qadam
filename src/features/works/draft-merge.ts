// The same draft open twice: two people of a team, or one person on two devices (P4-S15). What the page shows once it hears
// that somebody else has saved: their changes and mine. Only a text that both have changed cannot be put together, and there
// a person decides which one stays.
import { DRAFT_FIELDS, isSame, pickFields, type DraftField, type DraftValues } from './draft-copy'
import { tidyText } from './text'

const TEXTS = ['title', 'description'] as const satisfies DraftField[]
export type DraftText = (typeof TEXTS)[number]
/** The other text of every field that somebody has to decide about */
export type Asked = Partial<Record<DraftText, string>>

type Sides = {
  /** What the database had when the page heard from it last */
  base: DraftValues
  /** What the page has sent since then without an answer: it may be in the database, and is then nobody else's */
  sent: readonly Partial<DraftValues>[]
  mine: DraftValues
  /** What the database has now */
  theirs: DraftValues
}

/** When two have chosen differently, the work shows no more than either of them wanted. */
const FROM_NARROW: { [field in DraftField]?: readonly string[] } = {
  visibility: ['private', 'school', 'public'],
  authorDisplay: ['anonymous', 'pseudonym', 'name'],
}

/** Theirs without what I have taken out, then what I have added */
function mergeLists<T>(keyOf: (item: T) => string, base: T[], sent: T[], mine: T[], theirs: T[]): T[] {
  const keys = (items: T[]) => new Set(items.map(keyOf))
  const [before, known, have, there] = [keys(base), keys([...base, ...sent]), keys(mine), keys(theirs)]
  return [
    ...theirs.filter((item) => have.has(keyOf(item)) || !known.has(keyOf(item))),
    ...mine.filter((item) => !there.has(keyOf(item)) && !before.has(keyOf(item))),
  ]
}

export function mergeDraft({ base, sent, mine, theirs }: Sides): { values: DraftValues; asked: Asked } {
  const isMine = (field: DraftField) => sent.some((one) => field in one) || !isSame(field, base[field], mine[field])
  /** Somebody else has written there, and not the same */
  const isTheirs = (field: DraftField) =>
    ![base, ...sent, mine].some((one) => field in one && isSame(field, one[field]!, theirs[field]))

  const isEmpty = (field: DraftText, values: DraftValues) => tidyText(values[field]) === ''
  const givesWay = (field: DraftField) => {
    const order = FROM_NARROW[field]
    if (order) return order.indexOf(String(theirs[field])) < order.indexOf(String(mine[field]))
    return TEXTS.some((text) => text === field && isEmpty(text, mine)) // nobody's text goes because somebody has deleted it
  }

  const kept = DRAFT_FIELDS.filter((field) => isMine(field) && !(isTheirs(field) && givesWay(field)))
  const asked = TEXTS.filter(
    (field) => isMine(field) && isTheirs(field) && !isEmpty(field, mine) && !isEmpty(field, theirs),
  )
  return {
    values: {
      ...theirs,
      ...pickFields(mine, kept),
      tags: mergeLists(
        (tag) => tag,
        base.tags,
        sent.flatMap((one) => one.tags ?? []),
        mine.tags,
        theirs.tags,
      ),
      links: mergeLists(
        ({ url }) => url,
        base.links,
        sent.flatMap((one) => one.links ?? []),
        mine.links,
        theirs.links,
      ),
    },
    asked: pickFields(theirs, asked) as Asked,
  }
}
