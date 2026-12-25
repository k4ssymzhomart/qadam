// Message-tree helpers shared by request.ts, the unit tests and scripts/i18n-check.mjs's logic.
export type MessageTree = { [key: string]: string | MessageTree }

const isTree = (v: unknown): v is MessageTree => typeof v === 'object' && v !== null && !Array.isArray(v)

/** `override` wins wherever it has a string; RU fills every gap, so a missing KK/EN key renders in RU. */
export function deepMerge(base: MessageTree, override: MessageTree): MessageTree {
  const out: MessageTree = { ...base }
  for (const [key, value] of Object.entries(override)) {
    const current = out[key]
    out[key] = isTree(value) && isTree(current) ? deepMerge(current, value) : value
  }
  return out
}

/** Dotted paths of every leaf string. */
export function flattenKeys(tree: MessageTree, prefix = ''): string[] {
  return Object.entries(tree).flatMap(([key, value]) =>
    isTree(value) ? flattenKeys(value, `${prefix}${key}.`) : [`${prefix}${key}`],
  )
}

/** Leaf paths of `source` that `target` lacks. */
export function missingKeys(source: MessageTree, target: MessageTree): string[] {
  const have = new Set(flattenKeys(target))
  return flattenKeys(source).filter((key) => !have.has(key))
}
