import { render } from '@testing-library/react'
import { beforeEach, expect, it, vi } from 'vitest'
import { DotInStep, ShellDot } from '@/features/reviews/components/inbox-dot'

// The shell stays while pages change, and so does its dot; the inbox knows better [P5-S1].
const router = { refresh: vi.fn() }
vi.mock('next/navigation', () => ({ useRouter: () => router }))
const at = (lit: boolean, waiting: boolean) => (
  <ShellDot lit={lit}>
    <DotInStep waiting={waiting} />
  </ShellDot>
)
beforeEach(() => router.refresh.mockClear())

it.each([true, false])('says nothing while both agree (%s)', (same) => {
  render(at(same, same))
  expect(router.refresh).not.toHaveBeenCalled()
})

it.each([true, false])('a dot that is %s although the inbox says otherwise is read again, once', (lit) => {
  const page = render(at(lit, !lit))
  expect(router.refresh).toHaveBeenCalledOnce()
  page.rerender(at(lit, !lit)) // the numbers of the shell did not come: no second try
  expect(router.refresh).toHaveBeenCalledOnce()
  page.rerender(at(!lit, !lit))
  expect(router.refresh).toHaveBeenCalledOnce()
})
