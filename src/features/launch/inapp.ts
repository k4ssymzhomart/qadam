// In-app browser detection (docs/04 §3.6, docs/03 R27). Client-safe, no dependency. Google answers a sign-in from an
// embedded browser with `403 disallowed_useragent`, so those visitors get the open-in-browser sheet instead.
export type InAppStatus = {
  inApp: boolean
  blocksGoogle: boolean
  os: 'ios' | 'android' | 'other'
  /** Display name, or null when unknown (→ `auth.inappAppFallback`). */
  app: string | null
}

const APPS: [marker: string, app: string][] = [
  ['Instagram', 'Instagram'],
  ['FBAN', 'Facebook'],
  ['FBAV', 'Facebook'],
  ['FB_IAB', 'Facebook'],
  ['musical_ly', 'TikTok'],
  ['BytedanceWebview', 'TikTok'],
  ['Telegram', 'Telegram'],
  ['Line/', 'LINE'],
  ['MicroMessenger', 'WeChat'],
  ['Snapchat', 'Snapchat'],
  ['LinkedInApp', 'LinkedIn'],
]

export function inAppStatus(ua: string): InAppStatus {
  const ios = /iPhone|iPad/.test(ua)
  const os = ua.includes('Android') ? 'android' : ios ? 'ios' : 'other'
  const app = APPS.find(([marker]) => ua.includes(marker))?.[1] ?? null
  const webView = ua.includes('; wv)') || (ios && ua.includes('AppleWebKit') && !ua.includes('Safari/'))
  const inApp = app !== null || webView
  return { inApp, blocksGoogle: inApp, os, app }
}

/**
 * The browser's own status. An app installed on the iOS home screen also sends a user agent without `Safari/`, so the
 * WebView rule alone would hide Google sign-in there and offer an «open in browser» menu that does not exist.
 */
export function detectInApp(): InAppStatus {
  const status = inAppStatus(navigator.userAgent)
  const installed =
    (navigator as Navigator & { standalone?: boolean }).standalone === true ||
    window.matchMedia('(display-mode: standalone)').matches
  return installed ? { ...status, inApp: false, blocksGoogle: false } : status
}

/** Opens `url` in Chrome from an Android in-app browser; without Chrome the fallback URL opens. */
export function chromeIntentUrl(url: string): string {
  const { host, pathname, search } = new URL(url)
  const query = search ? `${search}&src=inapp` : '?src=inapp'
  return (
    `intent://${host}${pathname}${query}#Intent;scheme=https;package=com.android.chrome;` +
    `S.browser_fallback_url=${encodeURIComponent(url)};end`
  )
}
