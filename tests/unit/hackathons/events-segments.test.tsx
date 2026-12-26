import { act, cleanup, fireEvent, screen } from '@testing-library/react'
import { startTransition, use, useEffect, useState } from 'react'
import { beforeEach, expect, it, vi } from 'vitest'
import { renderWithIntl } from '../render'

// «Волонтёрство · Хакатоны» of the teacher: two pages with one control (docs/02 §7.34)
let answer: () => Promise<void>
let visit: (address: Promise<string>) => void
const router = {
  // As the router of Next does it: the page stays until the server has answered
  push: vi.fn((address: string) => {
    let arrive: (address: string) => void
    const page = new Promise<string>((resolve) => (arrive = resolve))
    answer = () => act(async () => arrive(address))
    startTransition(() => visit(page))
  }),
}
vi.mock('next/navigation', async (original) => ({ ...(await original<object>()), useRouter: () => router }))
const { EventsSegments } = await import('@/features/volunteer/components/events-segments')

function Pages() {
  const [address, setAddress] = useState<string | Promise<string>>('/teacher/initiatives')
  useEffect(() => {
    visit = setAddress
  }, [])
  const half =
    (typeof address === 'string' ? address : use(address)) === '/teacher/hackathons' ? 'hackathons' : 'initiatives'
  return (
    <main key={half} data-testid={`page-${half}`}>
      <EventsSegments value={half} panelId="events" />
    </main>
  )
}
const tab = (half: string) => screen.getByTestId(`teacher-events-${half}`)
const selected = () => screen.getByRole('tab', { selected: true })
const press = async (half: string) => {
  tab(half).focus()
  await act(async () => fireEvent.click(tab(half)))
}

beforeEach(() => {
  vi.clearAllMocks()
  renderWithIntl(<Pages />)
})

it('answers the tap at once, although the other half is still on its way', async () => {
  await press('hackathons')
  expect(screen.queryByTestId('page-initiatives')).not.toBeNull()
  expect(selected()).toBe(tab('hackathons'))
  await answer()
  expect(screen.queryByTestId('page-hackathons')).not.toBeNull()
  expect(selected()).toBe(tab('hackathons'))
})

it('lets the keyboard go on from the same tab on the other page', async () => {
  tab('initiatives').focus()
  await act(async () => fireEvent.keyDown(tab('initiatives'), { key: 'ArrowRight' }))
  expect(router.push).toHaveBeenCalledWith('/teacher/hackathons')
  expect(document.activeElement).toBe(tab('hackathons'))
  await answer()
  expect(document.activeElement).toBe(tab('hackathons'))
})

it('takes a changed mind back, and gives the keyboard nothing on a later visit', async () => {
  await press('hackathons')
  await press('initiatives')
  expect(selected()).toBe(tab('initiatives'))
  await answer()
  expect(screen.queryByTestId('page-initiatives')).not.toBeNull()

  cleanup()
  renderWithIntl(<Pages />)
  expect(document.activeElement).toBe(document.body)
})

it('gives the keyboard nothing on a page that nobody has asked for here', async () => {
  await press('hackathons')
  cleanup() // away to another part of the app before the answer
  renderWithIntl(<Pages />)
  expect(document.activeElement).toBe(document.body)
})
