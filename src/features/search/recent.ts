// «Недавние» of /search (P5 §6.2.10): the last eight searches, on this device only. The key starts with `qadam:`, so they go
// with the sign-out. Every access is guarded: a browser that blocks storage only loses the convenience.
import { isSearchable, tidySearch } from './state'

const KEY = 'qadam:search:recent'
const MAX = 8

/** What was searched for, each once however it was capitalised, the first one stays */
const distinct = (searches: string[]): string[] => {
  const seen = new Set<string>()
  return searches
    .filter((q) => isSearchable(q) && !seen.has(q.toLowerCase()) && seen.add(q.toLowerCase()))
    .slice(0, MAX)
}

/** The newest first */
export function readRecent(): string[] {
  try {
    const stored: unknown = JSON.parse(window.localStorage.getItem(KEY) ?? '[]')
    return Array.isArray(stored) ? distinct(stored.filter((q) => typeof q === 'string').map(tidySearch)) : []
  } catch {
    return []
  }
}

/**
 * Puts a search at the top; answers the new list, which the screen can show even when the device keeps nothing.
 * `insteadOf`: the same search a few letters earlier.
 */
export function rememberSearch(typed: string, insteadOf?: string): string[] {
  const q = tidySearch(typed)
  if (!isSearchable(q)) return readRecent()
  const before = readRecent().filter((one) => one !== insteadOf)
  const recent = distinct([q, ...before])
  try {
    window.localStorage.setItem(KEY, JSON.stringify(recent))
  } catch {
    /* storage blocked */
  }
  return recent
}

/** «Очистить» */
export function clearRecent(): void {
  try {
    window.localStorage.removeItem(KEY)
  } catch {
    /* storage blocked */
  }
}
