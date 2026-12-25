// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from 'vitest'

// The pseudonym and the signature are two settings (P2-S15), and the deletion screen has a title of its own.
type Failure = { code: string; message?: string } | null
const updates: { values: Record<string, unknown>; id: unknown }[] = []
let updateErrors: Failure[] = []
let readError: Failure = null
const refresh = vi.fn()
let viewer: { deletionRequestedAt: string | null } | null = null

vi.mock('next/cache', () => ({ refresh }))
vi.mock('next/server', () => ({ after: (fn: () => unknown) => fn() }))
vi.mock('next-intl/server', () => ({ getTranslations: async () => (key: string) => key }))
vi.mock('@/features/notifications/telegram-fanout', () => ({ flushTelegram: vi.fn() }))
vi.mock('@/features/analytics/components/activity-ping', () => ({ ActivityPing: () => null }))
vi.mock('@/features/privacy/components/deletion-pending-screen', () => ({ DeletionPendingScreen: () => null }))
vi.mock('@/lib/auth/viewer', () => ({
  getViewer: async () => viewer,
  requireViewer: async () => viewer,
  requireUserId: async () => 'me',
}))
vi.mock('@/lib/supabase/server', () => ({
  createClient: async () => ({
    from: () => ({
      select: () => ({
        eq: () => ({
          maybeSingle: async () =>
            readError
              ? { data: null, error: readError }
              : { data: { first_name: 'Аружан', last_name: 'Сейткали', pseudonym: 'qadam-ab12c' }, error: null },
        }),
      }),
      update: (values: Record<string, unknown>) => ({
        eq: async (_: string, id: unknown) => {
          updates.push({ values, id })
          return { error: updateErrors.shift() ?? null }
        },
      }),
    }),
  }),
}))

const { savePseudonym, saveSignature } = await import('@/features/privacy/actions')
const DONE = { ok: true, data: undefined }

beforeEach(() => {
  updates.length = 0
  updateErrors = []
  readError = null
  viewer = null
  refresh.mockClear()
})

describe('savePseudonym', () => {
  it('writes the pseudonym and nothing about the signature', async () => {
    expect(await savePseudonym({ pseudonym: ' Мандарин ' })).toEqual(DONE)
    expect(updates).toEqual([{ values: { pseudonym: 'Мандарин' }, id: 'me' }])
    expect(refresh).toHaveBeenCalledOnce()
  })
  it('keeps the generated one', async () => {
    expect(await savePseudonym({ pseudonym: 'qadam-ab12c' })).toEqual(DONE)
  })
  it('names the field when it is refused or taken, and saves nothing', async () => {
    expect(await savePseudonym({ pseudonym: 'Аружан 2010' })).toEqual({
      ok: false,
      error: { key: 'errors.pseudonym_real_name', field: 'pseudonym' },
    })
    expect(await savePseudonym({ pseudonym: 'ab' })).toMatchObject({ ok: false, error: { field: 'pseudonym' } })
    expect(await savePseudonym({})).toMatchObject({ ok: false, error: { field: 'pseudonym' } })
    expect(updates).toEqual([])
    updateErrors = [{ code: '23505' }]
    expect(await savePseudonym({ pseudonym: 'Мандарин' })).toEqual({
      ok: false,
      error: { key: 'errors.pseudonym_taken', field: 'pseudonym' },
    })
    expect(refresh).not.toHaveBeenCalled()
  })
  it('does not skip the real-name rule when the name cannot be read', async () => {
    readError = { code: 'XX000', message: 'down' }
    expect(await savePseudonym({ pseudonym: 'Аружан 2010' })).toEqual({ ok: false, error: { key: 'errors.generic' } })
    expect(updates).toEqual([])
  })
})

describe('saveSignature', () => {
  it('leaves the pseudonym alone when only the signature is sent', async () => {
    for (const display of ['pseudonym', 'name', 'anonymous'] as const) {
      updates.length = 0
      expect(await saveSignature({ display })).toEqual(DONE)
      expect(updates).toHaveLength(1)
      expect(JSON.parse(JSON.stringify(updates[0]!.values))).toEqual({ author_display_default: display })
    }
  })
  it('saves a pseudonym typed before another choice was made', async () => {
    expect(await saveSignature({ display: 'name', pseudonym: 'Мандарин' })).toEqual(DONE)
    expect(updates.map((u) => u.values)).toEqual([{ author_display_default: 'name' }, { pseudonym: 'Мандарин' }])
  })
  it('does not hold up another choice over a pseudonym that cannot be saved', async () => {
    expect(await saveSignature({ display: 'anonymous', pseudonym: 'ab' })).toEqual(DONE)
    expect(updates.map((u) => u.values)).toEqual([{ author_display_default: 'anonymous' }])
    updateErrors = [null, { code: '23505' }]
    expect(await saveSignature({ display: 'anonymous', pseudonym: 'Мандарин' })).toEqual(DONE)
  })
})

describe('the title of the deletion screen', () => {
  it('stands in for the title of every page below the layout', async () => {
    const { generateMetadata } = await import('@/app/(app)/layout')
    // Next’s own resolver: a template from a layout is applied to the title of the page
    const { resolveTitle } = await import('next/dist/lib/metadata/resolvers/resolve-title')
    const titleOf = async (page: string) => {
      const { title } = await generateMetadata()
      return resolveTitle(page, title ? resolveTitle(title, null).template : null).absolute
    }
    viewer = { deletionRequestedAt: null }
    expect(await titleOf('nav.profile · X')).toBe('nav.profile · X')
    viewer = { deletionRequestedAt: '2026-12-24T10:00:00Z' }
    const { brand } = await import('@/config/brand')
    for (const page of ['auth.signUpTitle · X', 'nav.profile · X'])
      expect(await titleOf(page)).toBe(`deletePendingTab · ${brand.name}`)
  })
  it('leaves the titles alone when nobody is signed in', async () => {
    const { generateMetadata } = await import('@/app/(app)/layout')
    expect(await generateMetadata()).toEqual({})
  })
})
