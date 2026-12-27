// @vitest-environment node
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import type { Viewer } from '@/lib/auth/viewer'
import { mockDb, refused } from '../teams/mock-db'
import { logs, withBot } from './telegram'

// Telegram is an extra on /me/qr, /notifications, /teacher, /me/coupon and in the onboarding: it never takes the page down.
let own: ReturnType<typeof mockDb>
const createClient = vi.fn(async () => own.client)
vi.mock('@/lib/supabase/server', () => ({ createClient }))
const { getTelegramOffer } = await import('@/features/telegram/queries')
const viewer = { id: '22222222-2222-4222-8222-222222222222', role: 'student' } as Viewer

beforeEach(() => {
  own = mockDb()
  createClient.mockClear()
  withBot()
})
afterEach(() => vi.unstubAllEnvs())

it('not linked, linked', async () => {
  expect(await getTelegramOffer(viewer)).toEqual({ bot: 'qadam_test_bot', linked: false })
  own.answer.mockReturnValue({ data: { username: null, is_blocked: false } })
  expect(await getTelegramOffer({ ...viewer })).toEqual({ bot: 'qadam_test_bot', linked: true })
})

it('no bot: nothing is offered and nothing is asked', async () => {
  withBot({ info: '' })
  expect(await getTelegramOffer(viewer)).toBeNull()
  expect(createClient).not.toHaveBeenCalled()
})

it('a failed question hides the offer and is written down without a person', async () => {
  const log = logs()
  own.answer.mockReturnValue(refused('57014'))
  expect(await getTelegramOffer(viewer)).toBeNull()
  expect(log()).toContain('telegram.offer')
  expect(log()).not.toContain(viewer.id)
})
