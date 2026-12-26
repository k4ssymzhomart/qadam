import { fireEvent, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { avatarPresets } from '@/config/avatars'
import { AvatarPicker } from '@/features/profile/components/avatar-picker'
import { renderWithIntl } from '../render'

vi.mock('@/features/profile/actions', () => ({ updateAvatarPreset: vi.fn() }))

describe('AvatarPicker', () => {
  it('is named with the initials that stand on it, so that a voice command finds it', () => {
    renderWithIntl(<AvatarPicker name="Аружан С." preset={null} />)
    fireEvent.click(screen.getByRole('button', { name: 'АС, Изменить аватар' }))
    expect(screen.getByRole('button', { name: 'АС, Инициалы' }).getAttribute('aria-pressed')).toBe('true')
  })

  it('needs no letters where a picture stands', () => {
    renderWithIntl(<AvatarPicker name="Аружан С." preset={avatarPresets[0]} />)
    expect(screen.getByTestId('me-avatar').getAttribute('aria-label')).toBe('Изменить аватар')
  })
})
