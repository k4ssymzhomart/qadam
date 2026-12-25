import { screen } from '@testing-library/react'
import { createTranslator } from 'next-intl'
import { describe, expect, it, vi } from 'vitest'
import ru from '../../messages/ru.json'
import { renderWithIntl } from './render'

// U3: renaming brand.name renames the manifest, the wordmark and every message that names the product.
vi.mock('@/config/brand', () => ({ brand: { name: 'Birge', nameKk: 'Бірге', tagline: { ru: '', kk: '', en: '' } } }))

describe('brand.name is the single source of the product name', () => {
  it('flows into the manifest', async () => {
    const { default: manifest } = await import('@/app/manifest')
    expect(manifest()).toMatchObject({ name: 'Birge', short_name: 'Birge' })
  })

  it('flows into the wordmark and its link label', async () => {
    const { Logo } = await import('@/components/ui/logo')
    renderWithIntl(<Logo />)
    expect(screen.getByRole('img', { name: 'Birge' }).textContent).toContain('Birge')
    renderWithIntl(<Logo href="/" />)
    expect(screen.getByRole('link', { name: 'Birge — на главную' })).toBeTruthy()
  })

  it('flows into messages through {brand}', async () => {
    const { brand } = await import('@/config/brand')
    const t = createTranslator({ locale: 'ru', messages: ru })
    expect(t('portal.committeeHelper', { brand: brand.name })).toBe('Нужен код приглашения от Birge.')
    expect(t('pwa.promptTitle', { brand: brand.name })).toBe('Поставь Birge на главный экран')
  })
})
