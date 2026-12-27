import { beforeEach, describe, expect, it, vi } from 'vitest'

// trackClientEvent (P1 §5.6 item 11, docs/01 §12.1): guests may send only portal_viewed (anonymous); every other
// client event needs a session and carries the caller's role, school and grade band.
const track = vi.fn()
const trackNow = vi.fn()
let claims: { sub: string } | null = null
const profile = { role: 'student', school_id: 's-1', grade: 9 }

vi.mock('@/features/analytics/track', () => ({ track, trackNow }))
vi.mock('next/headers', () => ({
  cookies: async () => ({ get: () => ({ value: 'kk' }) }),
  headers: async () => ({ get: (k: string) => (k === 'user-agent' ? 'Mozilla/5.0 (Linux; Android 15)' : null) }),
}))
vi.mock('@/lib/supabase/server', () => ({
  createClient: async () => ({
    auth: { getClaims: async () => ({ data: claims ? { claims } : null }) },
    rpc: async () => ({}),
    from: () => ({ select: () => ({ eq: () => ({ maybeSingle: async () => ({ data: profile }) }) }) }),
  }),
}))

const { trackClientEvent } = await import('@/features/analytics/actions')

describe('trackClientEvent', () => {
  beforeEach(() => {
    track.mockReset()
    trackNow.mockReset()
    claims = null
  })

  it('keeps portal_viewed anonymous, even for a signed-in visitor, and limits it', async () => {
    claims = { sub: 'u-1' }
    await trackClientEvent('portal_viewed', { segment: 'teacher' }, false)
    expect(trackNow).toHaveBeenCalledExactlyOnceWith(
      'portal_viewed',
      { segment: 'teacher' },
      expect.anything(),
      expect.any(Number), // an hour: anybody can send it
    )
    const [, , ctx] = trackNow.mock.calls[0]!
    expect(ctx).not.toHaveProperty('userId')
    expect(ctx).not.toHaveProperty('role')
  })

  it('drops other client events without a session', async () => {
    await trackClientEvent(
      'search_performed',
      { surface: 'global', filters_count: 0, results_bucket: '0', clicked: false },
      false,
    )
    expect(track).not.toHaveBeenCalled()
  })

  it('attaches the signed-in caller to other client events', async () => {
    claims = { sub: 'u-1' }
    await trackClientEvent(
      'search_performed',
      { surface: 'global', filters_count: 1, results_bucket: '1-5', clicked: true },
      true,
    )
    expect(track).toHaveBeenCalledWith(
      'search_performed',
      expect.anything(),
      expect.objectContaining({
        userId: 'u-1',
        role: 'student',
        schoolId: 's-1',
        grade: 9,
        standalone: true,
        locale: 'kk',
      }),
    )
  })

  it('refuses app_opened, unknown names and payloads over 1 KB', async () => {
    claims = { sub: 'u-1' }
    await trackClientEvent('app_opened', {}, false)
    await trackClientEvent('page_viewed', {}, false)
    await trackClientEvent('portal_viewed', { segment: 'student', pad: 'x'.repeat(1100) }, false)
    expect(track).not.toHaveBeenCalled()
    expect(trackNow).not.toHaveBeenCalled()
  })
})
