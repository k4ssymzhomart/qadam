'use client'
// Install state for InstallPrompt (docs/02 §5.4.8, docs/03 §11.5). The listener registers when this module loads,
// i.e. with the root layout's InstallProvider, so an early `beforeinstallprompt` is not missed.
import { useSyncExternalStore } from 'react'

export type BeforeInstallPromptEvent = Event & {
  prompt: () => Promise<void>
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>
}

export const DISMISSED_KEY = 'qadam:install:dismissed_at'
const DISMISS_MS = 14 * 24 * 60 * 60 * 1000

let deferred: BeforeInstallPromptEvent | null = null
const listeners = new Set<() => void>()
const emit = () => listeners.forEach((l) => l())

if (typeof window !== 'undefined') {
  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault() // keep the event; InstallPrompt calls prompt() on «Установить»
    deferred = e as BeforeInstallPromptEvent
    emit()
  })
  window.addEventListener('appinstalled', () => {
    deferred = null
    emit()
  })
}

function subscribe(listener: () => void) {
  listeners.add(listener)
  window.addEventListener('storage', listener)
  const media = window.matchMedia?.('(display-mode: standalone)')
  media?.addEventListener?.('change', listener)
  return () => {
    listeners.delete(listener)
    window.removeEventListener('storage', listener)
    media?.removeEventListener?.('change', listener)
  }
}

export const isStandalone = () =>
  Boolean(window.matchMedia?.('(display-mode: standalone)').matches) ||
  (navigator as Navigator & { standalone?: boolean }).standalone === true

/** iPhone, iPad, iPod, or an iPad that reports itself as a Mac (touch points > 1). */
export const isIos = () => {
  const ua = navigator.userAgent
  return /iPhone|iPad|iPod/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1)
}

// Storage can throw (Safari private mode, blocked site data): a dismissal then holds until the page reloads.
let dismissedInMemory = 0

export function isDismissed(now = Date.now()): boolean {
  let stored = 0
  try {
    stored = Number(window.localStorage.getItem(DISMISSED_KEY)) || 0
  } catch {
    /* storage blocked */
  }
  const at = Math.max(stored, dismissedInMemory)
  return at > 0 && now - at < DISMISS_MS
}

type Snapshot = 'server' | `${boolean}|${boolean}|${boolean}|${boolean}`
const snapshot = (): Snapshot => `${deferred !== null}|${isIos()}|${isStandalone()}|${isDismissed()}`

export type InstallState = {
  /** Chromium kept a `beforeinstallprompt` event */
  canPrompt: boolean
  ios: boolean
  standalone: boolean
  dismissed: boolean
}

export function useInstallState(): InstallState | null {
  const snap = useSyncExternalStore(subscribe, snapshot, (): Snapshot => 'server')
  if (snap === 'server') return null
  const [canPrompt, ios, standalone, dismissed] = snap.split('|').map((v) => v === 'true') as [
    boolean,
    boolean,
    boolean,
    boolean,
  ]
  return { canPrompt, ios, standalone, dismissed }
}

export async function promptInstall(): Promise<void> {
  const event = deferred
  if (!event) return
  await event.prompt()
  await event.userChoice.catch(() => undefined)
  deferred = null
  emit()
}

export function dismissInstall(): void {
  dismissedInMemory = Date.now()
  try {
    window.localStorage.setItem(DISMISSED_KEY, String(dismissedInMemory))
  } catch {
    /* storage blocked: dismissedInMemory holds */
  }
  emit()
}
