import { render } from '@testing-library/react'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { GoAttribution } from '@/features/launch/components/go-attribution'
import { TIME_TO_COUPON_MAX_MS } from '@/features/launch/config'

// When and from where somebody came to `/go` first (docs/04 §3.8, §5.10), and what the last person has left on the phone.
const KEY = 'qadam:go:binom'
const NOW = Date.parse('2026-12-28T06:00:00Z')
const saved = () => JSON.parse(localStorage.getItem(KEY) ?? 'null')

beforeEach(() => {
  localStorage.clear()
  sessionStorage.clear()
  vi.useFakeTimers({ now: NOW, toFake: ['Date'] })
})
afterEach(() => {
  vi.useRealTimers()
  vi.restoreAllMocks()
  document.cookie = 'sb-127-auth-token=; max-age=0'
})

it('keeps the first visit: where it came from and when', () => {
  render(<GoAttribution slug="binom" src="poster" />)
  expect(saved()).toEqual({ src: 'poster', t0: NOW })
  vi.setSystemTime(NOW + 60_000)
  render(<GoAttribution slug="binom" src="inapp" />) // the same visitor, now in Chrome
  expect(saved()).toEqual({ src: 'poster', t0: NOW })
})

it('a visit from before is another one', () => {
  render(<GoAttribution slug="binom" src="poster" />)
  vi.setSystemTime(NOW + TIME_TO_COUPON_MAX_MS)
  render(<GoAttribution slug="binom" src="screen" />)
  expect(saved()).toEqual({ src: 'screen', t0: NOW + TIME_TO_COUPON_MAX_MS })
})

it.each(['{', 'null', '[]', '{"t0":"soon"}'])('%s is nothing of ours: written anew', (raw) => {
  localStorage.setItem(KEY, raw)
  render(<GoAttribution slug="binom" src="link" />)
  expect(saved()).toEqual({ src: 'link', t0: NOW })
})

it('takes away what the last person has left, and keeps what belongs to this visit', () => {
  localStorage.setItem('qadam:coupon:v1:binom', '{}')
  localStorage.setItem('qadam:qr:v1', '{}')
  localStorage.setItem('qadam-pref:segment', 'student')
  sessionStorage.setItem('qadam:google_started_at', '1')
  sessionStorage.setItem('qadam:next', '/me')
  render(<GoAttribution slug="binom" src="screen" />)
  expect(Object.keys(localStorage).sort()).toEqual(['qadam-pref:segment', KEY])
  expect(Object.keys(sessionStorage).sort()).toEqual(['qadam:google_started_at', 'qadam:next'])
})

it('somebody who is signed in keeps their own', () => {
  document.cookie = 'sb-127-auth-token=base64-x'
  localStorage.setItem('qadam:coupon:v1:binom', '{}')
  render(<GoAttribution slug="binom" src="screen" />)
  expect(localStorage.getItem('qadam:coupon:v1:binom')).toBe('{}')
})

it('a browser that blocks storage is no reason to stop', () => {
  vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
    throw new Error('blocked')
  })
  expect(() => render(<GoAttribution slug="binom" src="screen" />)).not.toThrow()
})
