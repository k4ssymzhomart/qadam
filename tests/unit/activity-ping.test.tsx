import { render } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'

const pingActivity = vi.fn<(standalone: boolean) => Promise<void>>(async () => {})
vi.mock('@/features/analytics/actions', () => ({ pingActivity: (s: boolean) => pingActivity(s) }))

const { ActivityPing, ACTIVITY_KEY } = await import('@/features/analytics/components/activity-ping')

describe('ActivityPing (once per Almaty day per browser)', () => {
  beforeEach(() => {
    localStorage.clear()
    pingActivity.mockClear()
  })

  it('pings on the first mount of the day and not again', () => {
    render(<ActivityPing />)
    expect(pingActivity).toHaveBeenCalledOnce()
    expect(localStorage.getItem(ACTIVITY_KEY)).toMatch(/^\d{4}-\d{2}-\d{2}$/)
    render(<ActivityPing />)
    expect(pingActivity).toHaveBeenCalledOnce()
  })
})
