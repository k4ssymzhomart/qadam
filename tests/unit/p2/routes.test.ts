import { describe, expect, it } from 'vitest'
import { onboardingHref, roleHome, safeNext } from '@/lib/auth/routes'

describe('safeNext (P2 §5.5): only same-origin paths survive', () => {
  it.each(['/home', '/onboarding?role=teacher', '/go/binom', '/authors'])('keeps %s', (path) => {
    expect(safeNext(path)).toBe(path)
  })

  it.each([
    '//evil.com',
    'https://evil.com',
    '/\\evil.com',
    '/auth',
    '/auth/callback',
    '/home\n',
    '/\t/evil.com',
    'home',
    '',
    `/${'a'.repeat(512)}`,
    null,
    undefined,
    42,
  ])('turns %j into /', (value) => {
    expect(safeNext(value)).toBe('/')
  })
})

describe('roleHome (docs/03 §5.13)', () => {
  it.each([
    ['student', '/home'],
    ['teacher', '/teacher'],
    ['school_admin', '/teacher'],
    ['committee', '/committee'],
    ['admin', '/admin'],
  ] as const)('%s → %s', (role, home) => {
    expect(roleHome({ role, onboarded: true })).toBe(home)
    expect(roleHome({ role, onboarded: false })).toBe('/onboarding')
  })
})

describe('onboardingHref', () => {
  it('carries a self-service role and nothing else', () => {
    expect(onboardingHref('teacher')).toBe('/onboarding?role=teacher')
    expect(onboardingHref(null)).toBe('/onboarding')
    // school_admin and admin are never self-assigned
    expect(onboardingHref('admin')).toBe('/onboarding')
    expect(onboardingHref('x&next=//evil.com')).toBe('/onboarding')
  })
})
