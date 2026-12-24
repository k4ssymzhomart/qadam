import { afterEach, describe, expect, it, vi } from 'vitest'
import { chromeIntentUrl, detectInApp, inAppStatus } from '@/features/launch/inapp'

const IOS = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko)'
const ANDROID = 'Mozilla/5.0 (Linux; Android 15; SM-A556E'
const CHROME = 'AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/143.0.0.0 Mobile Safari/537.36'
const SAFARI = `${IOS} Version/18.5 Mobile/15E148 Safari/604.1`

describe('inAppStatus (docs/04 §3.6 rules, §8.2 vectors)', () => {
  it.each([
    ['Instagram iOS', `${IOS} Mobile/22F76 Instagram 400.0.0 (iPhone16,1; iOS 18_5)`, 'ios', 'Instagram'],
    ['Instagram Android', `${ANDROID}; wv) ${CHROME} Instagram 400.0.0 Android`, 'android', 'Instagram'],
    ['Facebook iOS', `${IOS} Mobile/22F76 [FBAN/FBIOS;FBAV/530.0]`, 'ios', 'Facebook'],
    ['Facebook Android', `${ANDROID}; wv) ${CHROME} [FB_IAB/FB4A;FBAV/530.0]`, 'android', 'Facebook'],
    ['TikTok iOS', `${IOS} Mobile/22F76 musical_ly_41.0 BytedanceWebview/d8a21c6`, 'ios', 'TikTok'],
    ['TikTok Android', `${ANDROID}) ${CHROME} BytedanceWebview/d8a21c6`, 'android', 'TikTok'],
    ['Telegram Android', `${ANDROID}; wv) ${CHROME} Telegram-Android/12.0`, 'android', 'Telegram'],
    ['unnamed Android WebView', `${ANDROID}; wv) ${CHROME}`, 'android', null],
    ['unnamed iOS WebView', `${IOS} Mobile/22F76`, 'ios', null],
  ])('%s blocks Google', (_name, ua, os, app) => {
    expect(inAppStatus(ua)).toEqual({ inApp: true, blocksGoogle: true, os, app })
  })

  it.each([
    ['Safari iOS and SFSafariViewController', SAFARI, 'ios'],
    ['Chrome iOS', `${IOS} CriOS/143.0.0.0 Mobile/15E148 Safari/604.1`, 'ios'],
    ['Chrome Android', `Mozilla/5.0 (Linux; Android 10; K) ${CHROME.replace('Version/4.0 ', '')}`, 'android'],
    [
      'Samsung Internet',
      'Mozilla/5.0 (Linux; Android 10; K) AppleWebKit/537.36 (KHTML, like Gecko) SamsungBrowser/29.0 Chrome/136.0.0.0 Mobile Safari/537.36',
      'android',
    ],
    [
      'desktop Safari',
      'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 Version/18.5 Safari/605.1.15',
      'other',
    ],
    ['empty', '', 'other'],
  ])('%s does not', (_name, ua, os) => {
    expect(inAppStatus(ua)).toEqual({ inApp: false, blocksGoogle: false, os, app: null })
  })
})

describe('detectInApp', () => {
  afterEach(() => vi.unstubAllGlobals())

  it('never flags the installed app: on iOS its user agent has no Safari/ either', () => {
    vi.stubGlobal('navigator', { userAgent: `${IOS} Mobile/15E148`, standalone: true })
    expect(detectInApp()).toMatchObject({ inApp: false, blocksGoogle: false, os: 'ios' })
    vi.stubGlobal('navigator', { userAgent: `${IOS} Mobile/15E148`, standalone: false })
    expect(detectInApp().blocksGoogle).toBe(true)
  })
})

describe('chromeIntentUrl', () => {
  it('opens Chrome with src=inapp and an encoded fallback', () => {
    expect(chromeIntentUrl('https://qadam.vercel.app/go/binom')).toBe(
      'intent://qadam.vercel.app/go/binom?src=inapp#Intent;scheme=https;package=com.android.chrome;' +
        'S.browser_fallback_url=https%3A%2F%2Fqadam.vercel.app%2Fgo%2Fbinom;end',
    )
  })

  it('appends to an existing query and drops the hash', () => {
    const url = 'https://qadam.vercel.app/signup?role=teacher#x'
    expect(chromeIntentUrl(url)).toContain('intent://qadam.vercel.app/signup?role=teacher&src=inapp#Intent;')
    expect(chromeIntentUrl(url)).toContain(`S.browser_fallback_url=${encodeURIComponent(url)};end`)
  })
})
