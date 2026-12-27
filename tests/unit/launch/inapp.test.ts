import { describe, expect, it } from 'vitest'
import { chromeIntentUrl, inAppStatus } from '@/features/launch/inapp'

// The apps and browsers of a school that the vectors of P2 (`tests/unit/p2/inapp.test.ts`) leave out. The strings are built
// like the real ones; what the apps really send is written down on the day of the device matrix (docs/04 §9.5).
const IPHONE = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko)'
const IPAD = 'Mozilla/5.0 (iPad; CPU OS 18_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko)'
const ANDROID = 'Mozilla/5.0 (Linux; Android 14; SM-A546E'
const ENGINE = 'AppleWebKit/537.36 (KHTML, like Gecko) Chrome/143.0.0.0'
const WEBVIEW = 'AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/143.0.0.0 Mobile Safari/537.36'

describe('inAppStatus: every marker of docs/04 §3.6', () => {
  it.each([
    // Names Safari itself, so that only its own name gives it away
    ['Snapchat iOS', `${IPHONE} Mobile/15E148 Snapchat/13.20.0 (like Safari/8617.2.4, panda)`, 'ios', 'Snapchat'],
    ['Snapchat Android', `${ANDROID}; wv) ${WEBVIEW} Snapchat/13.20.0 (SM-A546E; Android 14)`, 'android', 'Snapchat'],
    ['LINE iOS', `${IPHONE} Mobile/15E148 Safari Line/15.8.0`, 'ios', 'LINE'],
    ['LINE Android', `${ANDROID}) ${WEBVIEW} Line/15.8.0/IAB`, 'android', 'LINE'],
    ['WeChat iOS', `${IPHONE} Mobile/15E148 MicroMessenger/8.0.60 NetType/WIFI Language/ru`, 'ios', 'WeChat'],
    ['LinkedIn Android', `${ANDROID}) ${WEBVIEW} [LinkedInApp]`, 'android', 'LinkedIn'],
    ['Messenger, by FBAV alone', `${ANDROID}) ${WEBVIEW} [FBAV/500.0.0;]`, 'android', 'Facebook'],
    ['TikTok by its old name', `${ANDROID}) ${WEBVIEW} musical_ly_2023901030`, 'android', 'TikTok'],
    ['Telegram without wv', `${ANDROID}) ${WEBVIEW} Telegram-Android/12.1`, 'android', 'Telegram'],
    ['Instagram on an iPad', `${IPAD} Mobile/22F76 Instagram 400.0.0 (iPad13,1; iPadOS 18_5)`, 'ios', 'Instagram'],
  ])('%s blocks Google', (_, ua, os, app) =>
    expect(inAppStatus(ua)).toEqual({ inApp: true, blocksGoogle: true, os, app }),
  )

  it.each([
    ['VK Android', `${ANDROID}; wv) ${WEBVIEW} VKAndroidApp/8.120`, 'android'],
    ['Threads iOS', `${IPHONE} Mobile/22F76 Barcelona 400.0.0 (iPhone16,1; iOS 18_5)`, 'ios'],
  ])('%s has no name here and is a WebView all the same', (_, ua, os) =>
    expect(inAppStatus(ua)).toEqual({ inApp: true, blocksGoogle: true, os, app: null }),
  )
})

describe('inAppStatus: browsers that students have, where Google works', () => {
  it.each([
    ['Yandex Browser Android', `${ANDROID}) ${ENGINE} YaBrowser/25.12.0 Mobile Safari/537.36`, 'android'],
    ['Yandex Browser iOS', `${IPHONE} Version/18.5 YaBrowser/25.12.0 Mobile/15E148 Safari/604.1`, 'ios'],
    ['Mi Browser', `${ANDROID}) ${WEBVIEW} XiaoMi/MiuiBrowser/14.30.0-gn`, 'android'],
    ['Opera Android', `${ANDROID}) ${ENGINE} Mobile Safari/537.36 OPR/92.0.0.0`, 'android'],
    ['Edge Android', `${ANDROID}) ${ENGINE} Mobile Safari/537.36 EdgA/143.0.0.0`, 'android'],
    ['Edge iOS', `${IPHONE} Version/18.0 EdgiOS/143.0 Mobile/15E148 Safari/604.1`, 'ios'],
    ['Firefox Android', 'Mozilla/5.0 (Android 14; Mobile; rv:146.0) Gecko/146.0 Firefox/146.0', 'android'],
    ['Firefox iOS', `${IPHONE} FxiOS/146.0 Mobile/15E148 Safari/605.1.15`, 'ios'],
    ['the Google app iOS', `${IPHONE} GSA/390.0 Mobile/15E148 Safari/604.1`, 'ios'],
    [
      'Safari on an iPad, as a Mac',
      'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.5 Safari/605.1.15',
      'other',
    ],
    ['Safari on an iPad, as an iPad', `${IPAD} Version/18.5 Mobile/15E148 Safari/604.1`, 'ios'],
  ])('%s', (_, ua, os) => expect(inAppStatus(ua)).toEqual({ inApp: false, blocksGoogle: false, os, app: null }))
})

it('chromeIntentUrl: a poster keeps its source, and the way back opens the same address', () => {
  const url = 'https://qadam.example/go/binom?src=poster'
  expect(chromeIntentUrl(url)).toBe(
    'intent://qadam.example/go/binom?src=poster&src=inapp#Intent;scheme=https;package=com.android.chrome;' +
      `S.browser_fallback_url=${encodeURIComponent(url)};end`,
  )
})
