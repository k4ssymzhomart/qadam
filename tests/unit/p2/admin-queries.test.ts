import { beforeEach, expect, it, vi } from 'vitest'

// CAP-A7 [N6]: the one list of addresses in the product.
const listUsers = vi.fn()
let isAdmin = true
vi.mock('next-intl/server', () => ({ getLocale: async () => 'ru' }))
vi.mock('@/lib/auth/viewer', () => ({ requireViewer: async () => ({ isAdmin }) }))
vi.mock('@/lib/supabase/server', () => ({ createClient: async () => ({}) }))
vi.mock('@/lib/supabase/admin', () => ({ createAdminClient: () => ({ auth: { admin: { listUsers } } }) }))
const { getUnconfirmedEmails } = await import('@/features/admin/queries')

const now = Date.parse('2026-12-24T10:00:00Z')
const user = (id: string, rest: object) => ({
  id,
  email: `${id}@school.test`,
  created_at: '2026-12-20T10:00:00Z',
  app_metadata: { provider: 'email' },
  ...rest,
})
beforeEach(() => {
  listUsers.mockReset().mockResolvedValue({
    data: {
      users: [
        user('waiting', {}),
        user('confirmed', { email_confirmed_at: '2026-12-20T10:05:00Z' }),
        user('forgotten', { created_at: '2026-11-01T10:00:00Z' }),
        user('no-address', { email: undefined }),
      ],
    },
    error: null,
  })
})

it('lists recent accounts whose address nobody confirmed', async () => {
  isAdmin = true
  expect(await getUnconfirmedEmails(now)).toEqual([
    { id: 'waiting', email: 'waiting@school.test', created: '20 дек.', provider: 'email' },
  ])
})

it('gives nobody else an address, and does not even ask for them', async () => {
  isAdmin = false
  expect(await getUnconfirmedEmails(now)).toEqual([])
  expect(listUsers).not.toHaveBeenCalled()
})
