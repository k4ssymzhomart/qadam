import { act, fireEvent, screen } from '@testing-library/react'
import type { ComponentProps } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { CelebrationScreen } from '@/components/ui/celebration-screen'
import { inIntl, renderWithIntl } from '../render'
import { textOf } from './text-of'

type Props = ComponentProps<typeof CelebrationScreen>
const KEY = 'qadam:test_moment'
const moment = (props: Partial<Props> = {}) => (
  <CelebrationScreen
    art="medal"
    title="Твоя первая грамота!"
    body="Её можно скачать."
    primary={{ children: 'Открыть' }}
    {...props}
  />
)
const dialog = () => screen.queryByTestId<HTMLDialogElement>('celebration-screen')
const esc = () => fireEvent(dialog()!, new Event('cancel', { cancelable: true }))
const nextFrame = () => act(() => new Promise((done) => requestAnimationFrame(done)))

beforeEach(() => localStorage.clear())
afterEach(() => vi.restoreAllMocks())

describe('CelebrationScreen (docs/02 §5.4.14)', () => {
  it('is a modal dialog named by its title, with the focus on the title', () => {
    const showModal = vi.spyOn(HTMLDialogElement.prototype, 'showModal')
    renderWithIntl(moment())
    expect(showModal).toHaveBeenCalledTimes(1)
    expect(screen.getByRole('dialog', { name: 'Твоя первая грамота!' })).toBe(dialog())
    expect(dialog()?.getAttribute('aria-modal')).toBe('true')
    const title = screen.getByRole('heading', { level: 1 })
    expect(textOf(title)).toBe('Твоя первая грамота!')
    expect(document.activeElement).toBe(title)
  })

  it('has a white primary and a ghost; the picture is decorative and moves only when motion is welcome', () => {
    renderWithIntl(moment({ secondary: { children: 'Позже' } }))
    expect(screen.getByRole('button', { name: 'Открыть' }).dataset.variant).toBe('white')
    expect(screen.getByRole('button', { name: 'Позже' }).dataset.variant).toBe('ghost')
    const picture = dialog()?.querySelector('img')
    expect(picture?.getAttribute('alt')).toBe('')
    const animated = [dialog()!, ...dialog()!.querySelectorAll('*')].flatMap((el) =>
      [...el.classList].filter((name) => name.includes('animate-')),
    )
    expect(animated.length).toBeGreaterThan(0)
    expect(animated.every((name) => name.startsWith('motion-safe:'))).toBe(true)
  })

  it('every press runs its own handler, closes, and tells the caller once', () => {
    const calls: string[] = []
    renderWithIntl(
      moment({
        primary: { children: 'Открыть', onClick: () => calls.push('primary') },
        onClose: () => calls.push('closed'),
      }),
    )
    fireEvent.click(screen.getByRole('button', { name: 'Открыть' }))
    expect(calls).toEqual(['primary', 'closed'])
    expect(dialog()).toBeNull()
  })

  it('Esc presses the secondary button', () => {
    const onPrimary = vi.fn()
    const onSecondary = vi.fn()
    const onClose = vi.fn()
    renderWithIntl(
      moment({
        primary: { children: 'Открыть', onClick: onPrimary },
        secondary: { children: 'Позже', onClick: onSecondary },
        onClose,
      }),
    )
    esc()
    expect(onSecondary).toHaveBeenCalledTimes(1)
    expect(onPrimary).not.toHaveBeenCalled()
    expect(onClose).toHaveBeenCalledTimes(1)
    expect(dialog()).toBeNull()
  })

  it('Esc closes when there is one button only', () => {
    const onPrimary = vi.fn()
    const onClose = vi.fn()
    renderWithIntl(moment({ primary: { children: 'Понятно', onClick: onPrimary }, onClose }))
    esc()
    expect([onPrimary.mock.calls.length, onClose.mock.calls.length]).toEqual([0, 1])
    expect(dialog()).toBeNull()
  })

  it('tells the caller once when the browser closes it by itself', () => {
    const onClose = vi.fn()
    renderWithIntl(moment({ onClose }))
    act(() => dialog()!.close())
    expect(onClose).toHaveBeenCalledTimes(1)
    expect(dialog()).toBeNull()
  })

  it('with a storageKey it shows once per device', async () => {
    const { unmount } = renderWithIntl(moment({ storageKey: KEY }))
    expect(dialog()).toBeNull() // nothing before hydration: the server cannot know
    await nextFrame()
    expect(dialog()).not.toBeNull()
    expect(localStorage.getItem(KEY)).not.toBeNull() // seen from the moment it opens
    unmount()
    const { rerender } = renderWithIntl(moment({ storageKey: KEY }))
    await nextFrame()
    expect(dialog()).toBeNull()
    rerender(inIntl(moment({ storageKey: 'qadam:other_moment' })))
    await nextFrame()
    expect(dialog()).not.toBeNull()
  })

  it('still shows once, until a reload, when the storage is blocked', async () => {
    const blocked = () => {
      throw new DOMException('blocked', 'SecurityError')
    }
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(blocked)
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(blocked)
    const key = 'qadam:blocked_moment'
    const { unmount } = renderWithIntl(moment({ storageKey: key }))
    await nextFrame()
    expect(dialog()).not.toBeNull()
    unmount()
    renderWithIntl(moment({ storageKey: key }))
    await nextFrame()
    expect(dialog()).toBeNull()
  })
})
