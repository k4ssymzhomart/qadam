import { isValidElement, type ReactElement } from 'react'
import { beforeEach, describe, expect, it, vi } from 'vitest'

// /signup on the server: where a signed-in person goes, and what the form is told (P4-S18).
let viewer: { onboarded: boolean; role: string } | null
vi.mock('next/navigation', () => ({
  redirect: (to: string) => {
    throw new Error(`REDIRECT ${to}`)
  },
}))
vi.mock('next-intl/server', () => ({ getTranslations: async () => (key: string) => key }))
vi.mock('@/lib/auth/viewer', () => ({ getViewer: async () => viewer }))
vi.mock('@/features/auth/components/signup-screen', () => ({ SignupRole: () => null, SignupScreen: () => null }))
const { default: SignupPage } = await import('@/app/(auth)/signup/page')

const action = '/volunteer/20000000-0000-4000-a000-000000000001'
const open = async (query: Record<string, string>) => {
  const page = await SignupPage({ params: Promise.resolve({}), searchParams: Promise.resolve(query) })
  expect(isValidElement(page)).toBe(true)
  return (page as ReactElement<Record<string, unknown>>).props
}

beforeEach(() => {
  viewer = null
})

describe('/signup?next=', () => {
  it('tells the form which page has asked', async () => {
    expect(await open({ role: 'student', src: 'showcase', next: action })).toMatchObject({
      role: 'student',
      showcase: true,
      next: action,
    })
    expect((await open({ role: 'student' })).next).toBeUndefined()
  })
  it('never another site', async () => {
    for (const next of ['https://evil.test/', '//evil.test', '/..//evil.test'])
      expect((await open({ role: 'student', next })).next, next).toBe('/')
  })
  it('takes who is signed in already to that page', async () => {
    viewer = { onboarded: true, role: 'student' }
    await expect(open({ role: 'student', next: action })).rejects.toThrow(`REDIRECT ${action}`)
    await expect(open({ role: 'student' })).rejects.toThrow('REDIRECT /home')
    viewer = { onboarded: false, role: 'student' }
    await expect(open({ role: 'student', next: action })).rejects.toThrow('REDIRECT /onboarding?role=student')
  })
})
