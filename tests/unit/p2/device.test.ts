import { beforeEach, describe, expect, it } from 'vitest'
import { clearOfflineCaches } from '@/components/pwa/offline-storage'
import {
  readInvite,
  readSegment,
  readSignupHint,
  rememberMethod,
  rememberNext,
  rememberSource,
  saveInvite,
  saveSegment,
  takeNext,
} from '@/features/auth/device'

beforeEach(() => {
  localStorage.clear()
  sessionStorage.clear()
})

describe('portal segment', () => {
  it('defaults to student and ignores junk', () => {
    expect(readSegment()).toBe('student')
    localStorage.setItem('qadam-pref:segment', 'admin')
    expect(readSegment()).toBe('student')
  })
  it('moves the P1 key once and survives sign-out', () => {
    localStorage.setItem('qadam:portal:role', 'teacher')
    expect(readSegment()).toBe('teacher')
    expect(localStorage.getItem('qadam:portal:role')).toBeNull()
    clearOfflineCaches()
    expect(readSegment()).toBe('teacher')
    saveSegment('committee')
    expect(readSegment()).toBe('committee')
  })
})

describe('invite code', () => {
  it('is kept for 30 minutes', () => {
    saveInvite('KOM-DEMO-0001', 1_000)
    expect(readInvite(1_000 + 29 * 60_000)).toBe('KOM-DEMO-0001')
    expect(readInvite(1_000 + 31 * 60_000)).toBe('')
    expect(localStorage.getItem('qadam:invite:v1')).toBeNull()
  })
  it('ignores a broken value', () => {
    localStorage.setItem('qadam:invite:v1', '{')
    expect(readInvite()).toBe('')
  })
})

describe('where to go after onboarding', () => {
  it('returns a same-origin path once, else home', () => {
    rememberNext('/volunteer/1')
    expect(takeNext()).toBe('/volunteer/1')
    expect(takeNext()).toBe('/home')
  })
  it('never leaves the site or loops into onboarding', () => {
    for (const next of ['//evil.test', 'https://evil.test', '/onboarding?role=student', '/', '/login']) {
      sessionStorage.setItem('qadam:next', next)
      expect(takeNext()).toBe('/home')
    }
  })
})

it('signup hint: method and source, undefined when unknown', () => {
  expect(readSignupHint()).toEqual({ method: undefined, source: undefined })
  rememberMethod('password')
  rememberSource('showcase')
  expect(readSignupHint()).toEqual({ method: 'password', source: 'showcase' })
})
