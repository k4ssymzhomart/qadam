import { fireEvent, screen, within } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { LanguageSwitcher } from '@/components/shell/language-switcher'
import { TabBar } from '@/components/shell/tab-bar'
import { Art } from '@/components/ui/art'
import { Button } from '@/components/ui/button'
import { GoogleButton } from '@/components/ui/google-button'
import { IconButton } from '@/components/ui/icon-button'
import { HeaderEnd, SkipLink } from '@/components/ui/skip-link'
import { TextLink } from '@/components/ui/text-link'
import { renderWithIntl } from './render'

vi.mock('next/navigation', () => ({
  usePathname: () => '/home',
  useRouter: () => ({ refresh: () => {}, back: () => {} }),
}))
const setLocale = vi.fn((locale: string) => Promise.resolve({ ok: true as const, data: undefined, locale }))
vi.mock('@/features/profile/actions', () => ({ setLocale: (locale: string) => setLocale(locale) }))

describe('foundation components (P1 §9.1)', () => {
  it('Button: loading keeps the label, sets aria-busy, shows the spinner and ignores taps', () => {
    const onClick = vi.fn()
    renderWithIntl(
      <Button loading onClick={onClick} data-testid="b">
        Отправить
      </Button>,
    )
    const button = screen.getByTestId('b')
    expect(button.getAttribute('aria-busy')).toBe('true')
    expect(button.getAttribute('data-variant')).toBe('ink')
    expect(button.textContent).toContain('Отправить')
    expect(button.textContent).toContain('Загрузка…')
    expect(button.querySelector('svg.animate-spin')).not.toBeNull()
    fireEvent.click(button)
    expect(onClick).not.toHaveBeenCalled()
  })

  it('Button renders a link with href and sets data-variant', () => {
    renderWithIntl(
      <Button href="/explore" variant="soft">
        Витрина
      </Button>,
    )
    const link = screen.getByRole('link', { name: 'Витрина' })
    expect(link.getAttribute('href')).toBe('/explore')
    expect(link.getAttribute('data-variant')).toBe('soft')
  })

  it('Button: a white one does not vanish into a lilac card under the pointer', () => {
    renderWithIntl(
      <Button variant="white" tone="onLilac">
        Выбрать файлы
      </Button>,
    )
    const classes = screen.getByRole('button').className.split(' ')
    expect(classes.filter((c) => c.includes('lilac'))).toEqual(['hover:bg-lilac-2', 'active:bg-lilac-2'])
  })

  it('IconButton is named by its label and reflects pressed', () => {
    renderWithIntl(<IconButton glyph="star" label="В шортлист" pressed />)
    const button = screen.getByRole('button', { name: 'В шортлист' })
    expect(button.getAttribute('aria-pressed')).toBe('true')
  })

  it('Art is always decorative', () => {
    renderWithIntl(<Art name="stairs" size={124} priority data-testid="art" />)
    const img = screen.getByTestId('art')
    expect(img.getAttribute('alt')).toBe('')
    expect(img.getAttribute('loading')).toBe('eager')
    expect(img.getAttribute('src')).toContain('/art/stairs.webp')
  })

  it('TabBar marks the active tab with aria-current and names badges', () => {
    renderWithIntl(<TabBar role="student" pathname="/volunteer/1" badges={['projects']} />)
    const nav = screen.getByRole('navigation', { name: 'Основное меню' })
    const links = within(nav).getAllByRole('link')
    expect(links).toHaveLength(4)
    expect(screen.getByTestId('tab-volunteer').getAttribute('aria-current')).toBe('page')
    expect(screen.getByTestId('tab-home').getAttribute('aria-current')).toBeNull()
    expect(screen.getByRole('link', { name: 'Проекты, есть новое' })).toBeTruthy()
  })

  it('TextLink external opens a new tab and says so', () => {
    renderWithIntl(
      <TextLink href="https://example.com" external>
        Сайт
      </TextLink>,
    )
    const link = screen.getByRole('link')
    expect(link.getAttribute('target')).toBe('_blank')
    expect(link.getAttribute('rel')).toBe('noopener noreferrer')
    expect(link.textContent).toContain('(откроется в новой вкладке)')
  })

  it('GoogleButton is the ink action with the label', () => {
    const onClick = vi.fn()
    renderWithIntl(<GoogleButton label="Продолжить с Google" onClick={onClick} data-testid="g" />)
    const button = screen.getByTestId('g')
    expect(button.getAttribute('data-variant')).toBe('ink')
    fireEvent.click(button)
    expect(onClick).toHaveBeenCalledOnce()
  })

  it('LanguageSwitcher calls setLocale with the picked locale and marks languages', () => {
    renderWithIntl(<LanguageSwitcher variant="inline" />)
    const kk = screen.getByTestId('lang-option-kk')
    expect(kk.getAttribute('lang')).toBe('kk')
    // Who says what stands on the button has to reach it (WCAG 2.5.3): the short name comes first, as a word of its own
    expect(kk.getAttribute('aria-label')).toBe('Қаз, Қазақша')
    expect(screen.getByTestId('lang-option-ru').getAttribute('aria-pressed')).toBe('true')
    fireEvent.click(kk)
    expect(setLocale).toHaveBeenCalledWith('kk')
    expect(screen.getByRole('group', { name: 'Язык интерфейса: Русский' })).toBeTruthy()
  })

  it('LanguageSwitcher is named with the words that stand on it', () => {
    const { unmount } = renderWithIntl(<LanguageSwitcher variant="inline" fullNames />)
    expect(screen.getByRole('button', { name: 'Қазақша' })).toBeTruthy()
    unmount()
    renderWithIntl(<LanguageSwitcher variant="compact" />)
    expect(screen.getByTestId('lang-switcher').getAttribute('aria-label')).toBe('Язык интерфейса: Рус')
    expect(screen.getByTestId('lang-switcher').textContent).toBe('Рус')
  })

  it('SkipLink targets #main', () => {
    renderWithIntl(<SkipLink />)
    expect(screen.getByRole('link', { name: 'Перейти к содержимому' }).getAttribute('href')).toBe('#main')
  })
  it('SkipLink passes over a header inside #main as well', () => {
    renderWithIntl(
      <>
        <SkipLink />
        <main id="main">
          <header>
            <a href="/search">Поиск</a>
            <HeaderEnd />
          </header>
          <a href="/first">Первая</a>
        </main>
      </>,
    )
    fireEvent.click(screen.getByTestId('skip-link'))
    const { activeElement } = document
    const after = (name: string) =>
      activeElement!.compareDocumentPosition(screen.getByText(name)) & Node.DOCUMENT_POSITION_FOLLOWING
    expect([Boolean(after('Поиск')), Boolean(after('Первая'))]).toEqual([false, true])
  })
})
