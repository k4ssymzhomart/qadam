import { act, fireEvent, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { VerifiedBadge } from '@/components/ui/verified-badge'
import { textOf } from '../p3/text-of'
import { renderWithIntl } from '../render'

const by = { school: 'BINOM School', reviewer: 'Гульнара С.', date: '12 дек. 2026' }
const button = () => screen.getByTestId('verified-badge-button')
const popover = () => screen.queryByTestId('verified-badge-popover')
const mouse = { pointerType: 'mouse' }

describe('VerifiedBadge without a source', () => {
  it('is a picture with words, not a button: a card is one link already', () => {
    const { container } = renderWithIntl(<VerifiedBadge size={16} />)
    expect(textOf(container)).toBe('Проверено школой')
    expect(container.querySelector('.sr-only')).not.toBeNull()
    expect(screen.queryByRole('button')).toBeNull()
  })

  it('prints the words when asked to', () => {
    const { container } = renderWithIntl(<VerifiedBadge size={16} label />)
    expect(textOf(container)).toBe('Проверено школой')
    expect(container.querySelector('.sr-only')).toBeNull()
  })
})

describe('VerifiedBadge with a source', () => {
  it('opens a dialog that is not modal and says who, where and when', () => {
    renderWithIntl(<VerifiedBadge by={by} label />)
    expect(screen.getByRole('button', { name: 'Проверено школой BINOM School' })).toBe(button())
    expect([button().getAttribute('aria-haspopup'), button().getAttribute('aria-expanded')]).toEqual([
      'dialog',
      'false',
    ])
    expect(popover()).toBeNull()

    fireEvent.click(button())
    const dialog = screen.getByRole('dialog', { name: 'Подтверждено: Гульнара С. BINOM School · 12 дек. 2026' })
    expect(dialog).toBe(popover())
    expect(dialog.getAttribute('aria-modal')).toBeNull()
    expect(document.activeElement).toBe(dialog)
    expect(button().getAttribute('aria-expanded')).toBe('true')
    expect(button().getAttribute('aria-controls')).toBe(dialog.id)
  })

  it('names no teacher when there is none: a guest never gets one', () => {
    renderWithIntl(<VerifiedBadge by={{ ...by, reviewer: null }} />)
    fireEvent.click(button())
    expect(textOf(popover())).toBe('Проверено школойBINOM School · 12 дек. 2026')
  })

  it('Esc closes it, gives the focus back and leaves the sheet around it open', () => {
    renderWithIntl(<VerifiedBadge by={by} />)
    fireEvent.click(button())
    const passed = fireEvent.keyDown(popover()!, { key: 'Escape' })
    expect(passed).toBe(false) // preventDefault: a <dialog> around it does not close
    expect(popover()).toBeNull()
    expect(document.activeElement).toBe(button())
  })

  it('a second press, a press beside it and the focus moving on close it', () => {
    renderWithIntl(
      <>
        <VerifiedBadge by={by} />
        <a href="#next">Дальше</a>
      </>,
    )
    fireEvent.click(button())
    fireEvent.click(button())
    expect(popover()).toBeNull()

    fireEvent.click(button())
    fireEvent.pointerDown(document.body)
    expect(popover()).toBeNull()

    fireEvent.click(button())
    act(() => screen.getByText('Дальше').focus())
    expect(popover()).toBeNull()
  })

  it('the mouse opens it while it is over the badge and does not take the focus', () => {
    renderWithIntl(<VerifiedBadge by={by} data-testid="badge" />)
    const badge = screen.getByTestId('badge')
    fireEvent.pointerEnter(badge, mouse)
    expect(popover()).not.toBeNull()
    expect(document.activeElement).toBe(document.body)
    fireEvent.pointerLeave(badge, mouse)
    expect(popover()).toBeNull()

    // A press keeps it open after the mouse has gone
    fireEvent.pointerEnter(badge, mouse)
    fireEvent.click(button())
    fireEvent.pointerLeave(badge, mouse)
    expect(popover()).not.toBeNull()
  })

  it('a finger does not hover', () => {
    renderWithIntl(<VerifiedBadge by={by} data-testid="badge" />)
    fireEvent.pointerEnter(screen.getByTestId('badge'), { pointerType: 'touch' })
    expect(popover()).toBeNull()
  })

  it('takes its listeners away with it', () => {
    const removed = vi.spyOn(document, 'removeEventListener')
    const { unmount } = renderWithIntl(<VerifiedBadge by={by} />)
    fireEvent.click(button())
    unmount()
    expect(removed.mock.calls.map(([type]) => type)).toEqual(expect.arrayContaining(['pointerdown', 'keydown']))
    removed.mockRestore()
  })
})
