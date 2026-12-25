'use client'
import { useSyncExternalStore } from 'react'
import { detectInApp, type InAppStatus } from './inapp'

let status: InAppStatus | undefined
const subscribe = () => () => {}
const read = () => (status ??= detectInApp()) // one object per page load, as useSyncExternalStore needs

/** The visitor's in-app browser, or `null` while the page hydrates. */
export const useInApp = (): InAppStatus | null => useSyncExternalStore(subscribe, read, () => null)
