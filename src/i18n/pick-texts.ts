export type Texts = { [key: string]: string | Texts }

const isGroup = (value: unknown): value is Texts => typeof value === 'object' && value !== null

/** The named parts of the messages, each in its place: ['verify', 'launch.scan'] → { verify: {…}, launch: { scan: {…} } }. */
export function pickTexts(all: Texts, names: readonly string[]): Texts {
  return names.reduce<Texts>((picked, name) => {
    const path = name.split('.')
    const part = path.reduce<string | Texts | undefined>((at, key) => (isGroup(at) ? at[key] : undefined), all)
    if (part === undefined) return picked
    return joinTexts(picked, path.reduceRight<string | Texts>((inner, key) => ({ [key]: inner }), part) as Texts)
  }, {})
}

/** `more` on top of `texts`, group by group: two parts of one namespace stand side by side. Neither argument changes. */
export function joinTexts(texts: Texts, more: Texts): Texts {
  const joined = { ...texts }
  for (const [key, value] of Object.entries(more)) {
    const there = joined[key]
    joined[key] = isGroup(there) && isGroup(value) ? joinTexts(there, value) : value
  }
  return joined
}
