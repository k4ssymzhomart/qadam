import { act, renderHook, waitFor } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { BuilderPlace } from '@/features/works/builder-place'
import { newWork, WORK } from './work-form'

// The steps of the builder as entries of the browser's history: what the address says, and where «back» leads.
const router = { replace: vi.fn(), refresh: vi.fn() }
vi.mock('next/navigation', async (original) => ({ ...(await original<object>()), useRouter: () => router }))
const { builderDepth, useBuilderSteps } = await import('@/features/works/components/use-builder-steps')

const onMove = vi.fn()
type Props = { id: string | null }
const begin = (start: Partial<BuilderPlace> = {}, id: string | null = WORK, depth = 0) => {
  const values = newWork({ values: { type: 'research' } }).values
  return renderHook(
    ({ id }: Props) =>
      useBuilderSteps({
        start: { step: 'type', from: null, ...start },
        depth,
        id,
        draft: () => ({ id, values }),
        onMove,
      }),
    { initialProps: { id } },
  )
}
type Steps = ReturnType<typeof begin>['result']
const step = (steps: Steps) => steps.current.place.step
const hash = () => window.location.hash.replace(WORK, 'X')
const goesTo = (steps: Steps, to: string) => waitFor(() => expect(step(steps)).toBe(to))

beforeEach(() => {
  vi.clearAllMocks()
  window.scrollTo = vi.fn()
  window.history.pushState(null, '', '/projects/new')
})

it('gives every step an entry, so the browser goes one step back and forward', async () => {
  const { result: steps } = begin()
  const before = window.history.length
  act(() => steps.current.next())
  act(() => steps.current.next())
  expect([step(steps), hash(), window.history.length]).toEqual(['subject', '#draft=X&step=subject', before + 2])
  act(() => window.history.back())
  await goesTo(steps, 'text')
  expect(onMove).toHaveBeenCalledOnce() // what was typed is saved then
  act(() => window.history.forward())
  await goesTo(steps, 'subject')
  act(() => steps.current.back())
  await goesTo(steps, 'text')
  expect([hash(), window.history.length]).toEqual(['#draft=X&step=text', before + 2])
})

it('names the draft in the address as soon as there is one', () => {
  const { result: steps, rerender } = begin({}, null)
  expect(hash()).toBe('')
  act(() => steps.current.next())
  expect(hash()).toBe('#step=text')
  rerender({ id: WORK })
  expect(hash()).toBe('#draft=X&step=text')
})

it('opens no step that asks for a draft before there is one', () => {
  const { result: steps } = begin({ step: 'privacy', from: 'check' }, null)
  expect(steps.current.place).toEqual({ step: 'text', from: null })
})

it('leads from «Изменить» back to the summary, over the same entry', async () => {
  const { result: steps } = begin({ step: 'check' })
  act(() => steps.current.go('files', 'check'))
  expect(hash()).toBe('#draft=X&step=files&from=check')
  const entries = window.history.length
  act(() => steps.current.next())
  await goesTo(steps, 'check')
  expect(window.history.length).toBe(entries)
})

it('goes back without the browser when the step was opened by its address', () => {
  const { result: steps } = begin({ step: 'files' })
  const entries = window.history.length
  act(() => steps.current.back())
  expect([step(steps), hash(), window.history.length]).toEqual(['subject', '#draft=X&step=subject', entries])
})

describe('the way out', () => {
  it('takes the entries of the builder away first', async () => {
    const { result: steps } = begin()
    act(() => steps.current.next())
    act(() => steps.current.next())
    expect(builderDepth()).toBe(2)
    await act(async () => void (await steps.current.leave('/projects')))
    expect([hash(), builderDepth()]).toEqual(['#draft=X&step=type', 0])
    expect(router.replace).toHaveBeenCalledExactlyOnceWith('/projects')
    expect(onMove).not.toHaveBeenCalled() // nobody has asked for that step
  })

  it('knows after a reload how many there are', async () => {
    const { result: steps, unmount } = begin()
    act(() => steps.current.next())
    unmount()
    const { result: again } = begin({ step: 'text' }, WORK, builderDepth())
    await act(async () => void (await again.current.leave('/projects')))
    expect(hash()).toBe('#draft=X&step=type')
  })
})

it('gives the address back after the skip link, and the focus to the heading', async () => {
  document.body.innerHTML = '<main id="main"><h1 tabindex="-1">Название и описание</h1></main>'
  const { result: steps } = begin()
  act(() => steps.current.next())
  act(() => void (window.location.hash = 'main'))
  await waitFor(() => expect(document.activeElement?.tagName).toBe('H1'))
  expect([step(steps), hash()]).toEqual(['text', '#draft=X&step=text'])
  expect(onMove).not.toHaveBeenCalled()
  document.body.innerHTML = ''
})
