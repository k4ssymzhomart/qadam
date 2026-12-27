'use client'
// How this phone behaves while it scans. The choice belongs to the phone and not to the person (`qadam-pref:`): at the buffet
// it goes from hand to hand.
import { useSyncExternalStore } from 'react'
import { SCAN_PREF_KEY } from './config'

export type ScanPrefs = {
  sound: boolean
  /** Back to the camera 2.5 s after a green screen */
  autoReturn: boolean
}
const DEFAULTS: ScanPrefs = { sound: false, autoReturn: true }

let current: ScanPrefs | null = null
const listeners = new Set<() => void>()

function load(): ScanPrefs {
  try {
    const kept = JSON.parse(window.localStorage.getItem(SCAN_PREF_KEY) ?? '{}') as Record<string, unknown> | null
    return { sound: kept?.sound === true, autoReturn: kept?.autoReturn !== false }
  } catch {
    return DEFAULTS // storage is blocked, or something else wrote there
  }
}
const read = () => (current ??= load())

export function setScanPrefs(change: Partial<ScanPrefs>) {
  current = { ...read(), ...change }
  try {
    window.localStorage.setItem(SCAN_PREF_KEY, JSON.stringify(current))
  } catch {
    // then it holds until the page is loaded again
  }
  listeners.forEach((changed) => changed())
}

function subscribe(changed: () => void) {
  listeners.add(changed)
  return () => listeners.delete(changed)
}
export const useScanPrefs = (): ScanPrefs => useSyncExternalStore(subscribe, read, () => DEFAULTS)
