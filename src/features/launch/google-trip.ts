// When the form of `/go` went to Google (docs/04 §3.6). Google refuses some browsers on a page that offers no way on: who is
// back within three minutes and not signed in is told what to try. A browser without storage only loses that hint.
import { GOOGLE_RECOVERY_MS, GOOGLE_STARTED_KEY } from './config'

export function rememberTrip(): void {
  try {
    window.sessionStorage.setItem(GOOGLE_STARTED_KEY, String(Date.now()))
  } catch {
    /* storage blocked */
  }
}

export function forgetTrip(): void {
  try {
    window.sessionStorage.removeItem(GOOGLE_STARTED_KEY)
  } catch {
    /* storage blocked */
  }
}

export function isBackFromTrip(): boolean {
  try {
    return Date.now() - Number(window.sessionStorage.getItem(GOOGLE_STARTED_KEY)) < GOOGLE_RECOVERY_MS
  } catch {
    return false
  }
}
