import { AuthRetryableFetchError } from '@supabase/supabase-js'
import { beforeEach, expect, it, vi } from 'vitest'

// N9 · US-PRIV-07: an open form of a work saves by itself. On a shared phone the session may have become another one.
const getSession = vi.fn()
vi.mock('@/lib/supabase/client', () => ({ createClient: () => ({ auth: { getSession } }) }))
const { whileSignedIn } = await import('@/features/works/while-signed-in')

const DONE = { ok: true, data: 'saved' } as const
const REFUSED = { ok: false, error: { key: 'projects.builder.signedOut' } }
const save = vi.fn(async () => DONE)
const session = (id: string | null, error: Error | null = null) =>
  getSession.mockResolvedValue({ data: { session: id && { user: { id } } }, error })
beforeEach(() => void vi.clearAllMocks())

it('saves for the person who has opened the form', async () => {
  session('aru')
  expect(await whileSignedIn('aru', save)).toEqual(DONE)
})
it.each([
  ['nobody', null],
  ['somebody else', 'dana'],
])('saves nothing when %s is signed in', async (_, id) => {
  session(id)
  expect(await whileSignedIn('aru', save)).toEqual(REFUSED)
  expect(save).not.toHaveBeenCalled()
})
it('leaves it to the server when the browser cannot tell', async () => {
  session(null, new AuthRetryableFetchError('offline', 0))
  expect(await whileSignedIn('aru', save)).toEqual(DONE)
  getSession.mockRejectedValue(new Error('storage blocked'))
  expect(await whileSignedIn('aru', save)).toEqual(DONE)
})
