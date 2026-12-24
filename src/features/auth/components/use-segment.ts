'use client'
import { useSyncExternalStore } from 'react'
import type { SelfServiceRole } from '@/lib/auth/routes'
import { readSegment } from '../device'

const subscribe = (cb: () => void) => {
  window.addEventListener('storage', cb)
  return () => window.removeEventListener('storage', cb)
}

/** The last role picked on this device (docs/02 §7.1), read without a hydration mismatch. */
export const useSegment = (): SelfServiceRole => useSyncExternalStore(subscribe, readSegment, () => 'student')
