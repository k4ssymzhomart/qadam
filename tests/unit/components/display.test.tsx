import { screen, within } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { DisplaySection } from '@/app/dev/ui/_sections/display'
import { ActivityStrip, type ActivityDay } from '@/components/ui/activity-strip'
import { Avatar, AvatarStack } from '@/components/ui/avatar'
import { ListRow } from '@/components/ui/list-row'
import { ProgressBar } from '@/components/ui/progress-bar'
import { Ring } from '@/components/ui/ring'
import { StatusPill, statusTone } from '@/components/ui/status-pill'
import { renderWithIntl } from '../render'

// P1 §9.1 · display kit (docs/02 §5.6): tone and glyph mapping, accessible names and values.

describe('StatusPill (docs/02 §8.6)', () => {
  it('maps work_status · needs_revision to the warning tone and the pencil glyph', () => {
    expect(statusTone('work_status', 'needs_revision')).toEqual({ tone: 'warning', glyph: 'pencil' })

    renderWithIntl(<StatusPill kind="work_status" status="needs_revision" label="Нужна доработка" data-testid="pill" />)
    const pill = screen.getByTestId('pill')
    expect(pill.textContent).toBe('Нужна доработка')
    expect(pill.dataset.tone).toBe('warning')
    expect(pill.className).toContain('bg-warning-soft')
    expect(pill.className).toContain('text-warning-ink')
    expect(pill.querySelector('svg.lucide-pencil')).not.toBeNull()
  })

  it('shows neutral statuses without a glyph and confirms attendance only when confirmed', () => {
    renderWithIntl(<StatusPill kind="work_status" status="draft" label="Черновик" data-testid="draft" />)
    const draft = screen.getByTestId('draft')
    expect(draft.dataset.tone).toBe('neutral')
    expect(draft.className).toContain('bg-mist')
    expect(draft.className).toContain('text-muted')
    expect(draft.querySelector('svg')).toBeNull()

    expect(statusTone('signup_status', 'attended')).toEqual({ tone: 'warning', glyph: 'hourglass' })
    expect(statusTone('signup_status', 'attended', true)).toEqual({ tone: 'success', glyph: 'check' })
    expect(statusTone('initiative_status', 'cancelled')).toEqual({ tone: 'danger', glyph: 'x-circle' })
  })
})

describe('Ring', () => {
  it('names itself «Места: 28 из 30»', () => {
    renderWithIntl(<Ring value={28} max={30} label="Места" />)
    expect(screen.getByRole('img', { name: 'Места: 28 из 30' })).toBeTruthy()
  })

  it('grows its drawing with the box, which follows the text size', () => {
    renderWithIntl(<Ring value={1} max={3} label="Места" />)
    expect(screen.getByRole('img').querySelector('svg')!.classList.contains('size-full')).toBe(true)
  })
})

describe('ProgressBar', () => {
  it('exposes its values, clamped to the range', () => {
    renderWithIntl(
      <>
        <ProgressBar value={24} pending={3} max={40} label="Часы волонтёрства" />
        <ProgressBar value={120} label="Загрузка файла" />
      </>,
    )
    const hours = screen.getByRole('progressbar', { name: 'Часы волонтёрства' })
    expect(hours.getAttribute('aria-valuenow')).toBe('24')
    expect(hours.getAttribute('aria-valuemin')).toBe('0')
    expect(hours.getAttribute('aria-valuemax')).toBe('40')
    expect(screen.getByRole('progressbar', { name: 'Загрузка файла' }).getAttribute('aria-valuenow')).toBe('100')
  })

  it('has no aria-valuenow while indeterminate', () => {
    renderWithIntl(<ProgressBar indeterminate label="Загрузка файла" />)
    const bar = screen.getByRole('progressbar', { name: 'Загрузка файла' })
    expect(bar.hasAttribute('aria-valuenow')).toBe(false)
    expect(bar.querySelector('.motion-safe\\:animate-indeterminate')).not.toBeNull()
  })
})

describe('Avatar', () => {
  it('shows the initials of up to two words and is named by the display name', () => {
    renderWithIntl(
      <>
        <Avatar name="Аружан С." size={56} />
        <Avatar name="Әлия Мұратқызы Қасымова" size={40} />
        <Avatar name="Г. Сериковна" size={24} decorative />
      </>,
    )
    expect(screen.getByRole('img', { name: 'Аружан С.' }).textContent).toBe('АС')
    expect(screen.getByRole('img', { name: 'Әлия Мұратқызы Қасымова' }).textContent).toBe('ӘМ')
    expect(screen.queryByRole('img', { name: 'Г. Сериковна' })).toBeNull()
  })

  it('draws a preset as decorative art instead of initials', () => {
    renderWithIntl(<Avatar name="Аружан С." preset="rocket" size={56} />)
    const avatar = screen.getByRole('img', { name: 'Аружан С.' })
    const art = avatar.querySelector('img')
    expect(art?.getAttribute('alt')).toBe('')
    expect(art?.getAttribute('src')).toContain('/art/rocket.webp')
    expect(avatar.textContent).toBe('')
  })

  it('throws in development for a preset that is unsafe on violet', () => {
    const quiet = vi.spyOn(console, 'error').mockImplementation(() => {})
    try {
      expect(() => renderWithIntl(<Avatar name="Аружан С." preset="heart" size={56} />)).toThrow(
        /not allowed on violet/,
      )
      expect(() => renderWithIntl(<Avatar name="Аружан С." preset="bell" size={40} />)).toThrow(/moderate/)
    } finally {
      quiet.mockRestore()
    }
  })
})

describe('AvatarStack', () => {
  const team = ['Аружан С.', 'Ержан Т.', 'Әлия Қ.', 'Нурлан Б.', 'Дана К.', 'Тимур А.'].map((name) => ({ name }))

  it('shows four avatars, a «+N» circle and «4 из 6 участников»', () => {
    renderWithIntl(<AvatarStack people={team} />)
    const stack = screen.getByRole('img', { name: '4 из 6 участников' })
    expect(stack.querySelectorAll('[data-surface="violet"]')).toHaveLength(4)
    expect(stack.textContent).toContain('+2')
  })

  it('counts members that were not loaded', () => {
    renderWithIntl(<AvatarStack people={team.slice(0, 4)} total={12} size={40} />)
    expect(screen.getByRole('img', { name: '4 из 12 участников' }).textContent).toContain('+8')
  })

  it('has no «+N» when everyone fits', () => {
    renderWithIntl(<AvatarStack people={team.slice(0, 3)} size={24} />)
    expect(screen.getByRole('img', { name: '3 из 3 участников' }).textContent).not.toContain('+')
  })
})

describe('ListRow', () => {
  it('names a trailing switch with the row label', () => {
    renderWithIntl(
      <ListRow
        label="Новые акции"
        trailing="toggle"
        trailingContent={<button type="button" role="switch" aria-checked="false" />}
      />,
    )
    expect(screen.getByRole('switch', { name: 'Новые акции' })).toBeTruthy()
  })
})

describe('ActivityStrip', () => {
  const days: ActivityDay[] = [
    { date: '2026-12-14', label: 'Пн, 14 декабря', weekday: 'пн', state: 'confirmed' },
    { date: '2026-12-15', label: 'Вт, 15 декабря', weekday: 'вт', state: 'planned' },
    { date: '2026-12-16', label: 'Ср, 16 декабря', weekday: 'ср', state: 'none' },
  ]

  it('labels every day in full inside an ordered list named by the title', () => {
    renderWithIntl(<ActivityStrip days={days} today="2026-12-15" title="На этой неделе: 2" />)
    const list = screen.getByRole('list', { name: 'На этой неделе: 2' })
    const items = within(list).getAllByRole('listitem')
    expect(items.map((li) => li.textContent)).toEqual([
      'пнПн, 14 декабря: участие подтверждено',
      'втВт, 15 декабря: запланировано',
      'срСр, 16 декабря: ничего не запланировано',
    ])
    expect(items[1]?.getAttribute('aria-current')).toBe('date')
    expect(items[0]?.hasAttribute('aria-current')).toBe(false)
  })
})

describe('/dev/ui display gallery (P1-S3)', () => {
  it('renders one labelled section per component', () => {
    renderWithIntl(<DisplaySection />)
    const ids = ['card', 'list-row', 'settings-section', 'section-header', 'summary-card', 'ring', 'progress-bar']
    for (const id of [...ids, 'activity-strip', 'tag', 'status-pill', 'avatar', 'avatar-stack']) {
      const section = screen.getByTestId(`gallery-${id}`)
      expect(section.getAttribute('aria-labelledby')).toBe(`gallery-${id}-title`)
    }
    expect(screen.getAllByRole('switch').length).toBeGreaterThan(0)
  })
})
