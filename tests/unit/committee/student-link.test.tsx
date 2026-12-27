import { act, fireEvent, screen } from '@testing-library/react'
import type { ComponentProps, MouseEvent } from 'react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { StudentLink, useStudentLink } from '@/components/committee/student-link'
import { Button } from '@/components/ui/button'
import { SearchResults } from '@/features/search/components/search-results'
import { renderWithIntl } from '../render'

// P5-S9, §8: opening a portfolio writes one line into the audit log, and the student reads each of them.
const going = vi.hoisted(() => ({ calls: [] as string[] }))
vi.mock('next/navigation', async () => {
  const { startTransition } = await import('react')
  return {
    useRouter: () => ({
      push: (href: string) => {
        going.calls.push(href)
        startTransition(() => new Promise<void>(() => {})) // on its way
      },
    }),
  }
})
const links = vi.hoisted(() => ({ prefetch: [] as unknown[] }))
vi.mock('next/link', () => ({
  // As in Next: a plain click asks `onNavigate` first
  default: ({
    prefetch,
    onNavigate,
    ...props
  }: ComponentProps<'a'> & { prefetch?: unknown; onNavigate?: (event: { preventDefault: () => void }) => void }) => {
    links.prefetch.push(prefetch)
    const click = (event: MouseEvent) => {
      event.preventDefault() // jsdom goes nowhere
      if (!event.metaKey) onNavigate?.({ preventDefault: () => {} })
    }
    return <a {...props} onClick={click} />
  },
}))

beforeEach(() => {
  going.calls.length = 0
  links.prefetch.length = 0
})
const click = (options = {}) => act(async () => void fireEvent.click(screen.getByRole('link'), options))

function Open() {
  return <Button {...useStudentLink('s1')}>Открыть</Button>
}

const FOUND = {
  section: 'profiles' as const,
  hits: [{ id: 's1', title: 'Аружан С.', subtitle: null, href: '/committee/students/s1' }],
}

describe('the way to the page of a student', () => {
  it.each([
    ['a name', <StudentLink key="a" studentId="s1" />],
    ['a button', <Open key="b" />],
    ['a row of the search', <SearchResults key="c" groups={[FOUND]} whole onSection={() => {}} />],
  ])('%s opens it once: a second tap waits for the page of the first', async (_what, ui) => {
    renderWithIntl(ui)
    expect(screen.getByRole('link').getAttribute('href')).toBe('/committee/students/s1')
    await click({ detail: 1 })
    await click({ detail: 2 })
    expect(going.calls).toEqual(['/committee/students/s1'])
  })

  it('is never fetched ahead of time', () => {
    renderWithIntl(<StudentLink studentId="s1">Аружан С.</StudentLink>)
    renderWithIntl(<Open />)
    expect(new Set(links.prefetch)).toEqual(new Set([false]))
  })

  it('leaves a new tab to the browser', async () => {
    renderWithIntl(<StudentLink studentId="s1">Аружан С.</StudentLink>)
    await click({ metaKey: true })
    expect(going.calls).toEqual([])
  })
})
