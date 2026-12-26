import { fireEvent, screen, within } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { HackathonCard } from '@/components/hackathons/hackathon-card'
import { PartnerSeals } from '@/components/ui/partner-seals'
import type { HackathonCardItem, HackathonStatus } from '@/features/hackathons/types'
import ru from '../../../messages/ru.json'
import { textOf } from '../p3/text-of'
import { renderWithIntl } from '../render'

const hackathon = (over: Partial<HackathonCardItem> = {}): HackathonCardItem => ({
  id: 'h-1',
  href: '/hackathons/h-1',
  title: 'Smart City Hack',
  summary: 'Решения для города',
  status: 'registration_open',
  dates: '20–21 дек.',
  teamSize: { min: 2, max: 4 },
  registrationUntil: '18 дек., 18:00',
  partners: [{ name: 'BI Group', sealUrl: null }],
  teams: 3,
  ...over,
})
const show = (over: Partial<HackathonCardItem> = {}, extra: { onOpen?: () => void; as?: 'li' } = {}) => {
  renderWithIntl(<HackathonCard hackathon={hackathon(over)} {...extra} />)
  return screen.getByTestId('hackathon-card')
}

describe('HackathonCard (docs/02 §5.7.4)', () => {
  it('says when, for whom and until when, and is one link', () => {
    const card = show()
    expect([card.tagName, card.dataset.id]).toEqual(['ARTICLE', 'h-1'])
    const link = within(card).getByRole('link', { name: 'Smart City Hack' })
    expect(link.getAttribute('href')).toBe('/hackathons/h-1')
    expect(within(card).getByRole('heading', { level: 3 }).contains(link)).toBe(true)
    for (const words of ['Хакатон · 20–21 дек.', 'Команды 2–4 человека', 'Регистрация до 18 дек., 18:00'])
      expect(textOf(card)).toContain(words)
    expect(within(card).queryByRole('button')).toBeNull()
  })

  it('counts people in Russian', () => {
    const size = (min: number, max: number) => {
      const { unmount } = renderWithIntl(<HackathonCard hackathon={hackathon({ teamSize: { min, max } })} />)
      const text = textOf(screen.getByTestId('hackathon-card')).match(/Команды .*?человека?/)?.[0]
      unmount()
      return text
    }
    expect([size(3, 5), size(1, 3), size(3, 3), size(1, 1)]).toEqual([
      'Команды 3–5 человек',
      'Команды 1–3 человека',
      'Команды из 3 человек',
      'Команды из 1 человека',
    ])
  })

  it('leaves out what the showcase does not know', () => {
    const card = show({ teamSize: null, registrationUntil: null, partners: [] })
    expect(textOf(card)).not.toMatch(/Команды|Регистрация до/)
    expect(within(card).queryByRole('list')).toBeNull()
  })

  it.each(Object.keys(ru.hackathons.status) as HackathonStatus[])('%s has its words on the violet card', (status) => {
    const pill = within(show({ status })).getByTestId('hackathon-card-status')
    expect(textOf(pill)).toBe(ru.hackathons.status[status])
    expect(pill.className).toContain('bg-white')
  })

  it('is a button that opens a sheet where there is no page to go to', () => {
    const onOpen = vi.fn()
    const card = show({}, { onOpen })
    expect(within(card).queryByRole('link')).toBeNull()
    const button = within(card).getByRole('button', { name: 'Smart City Hack' })
    expect(button.getAttribute('aria-haspopup')).toBe('dialog')
    fireEvent.click(button)
    expect(onOpen).toHaveBeenCalledTimes(1)
  })

  it('stands in a list as an item', () => {
    renderWithIntl(
      <ul>
        <HackathonCard as="li" titleAs="h2" hackathon={hackathon({ partners: [] })} />
      </ul>,
    )
    expect(within(screen.getByRole('listitem')).getByRole('heading', { level: 2 })).not.toBeNull()
  })
})

describe('PartnerSeals (docs/02 §3.6)', () => {
  const png = { name: 'BI Group', sealUrl: 'https://db.test/seals/a.PNG?token=1.jpg' }
  const jpeg = { name: 'Astana Hub', sealUrl: 'https://db.test/seals/b.jpeg?token=1' }
  const none = { name: 'Парк «Ботанический сад»' }
  const alts = () => screen.queryAllByRole('img').map((image) => image.getAttribute('alt'))

  it('shows the seals with their names, and the name alone without a seal', () => {
    renderWithIntl(<PartnerSeals partners={[png, jpeg, none]} />)
    expect(alts()).toEqual(['Печать BI Group', 'Печать Astana Hub'])
    expect(screen.getByText(none.name)).not.toBeNull()
  })

  it('on violet makes a PNG white; a JPEG has no transparency and becomes a name', () => {
    renderWithIntl(<PartnerSeals partners={[png, jpeg, none]} tone="onViolet" size={24} />)
    expect(alts()).toEqual(['Печать BI Group'])
    expect(screen.getByRole('img').className).toMatch(/h-6.*brightness-0 invert/)
    expect(screen.getByText('Astana Hub')).not.toBeNull()
  })

  it('shows the name when the file of a seal does not load', () => {
    renderWithIntl(<PartnerSeals partners={[png, jpeg]} />)
    fireEvent.error(screen.getByAltText('Печать BI Group'))
    expect(alts()).toEqual(['Печать Astana Hub'])
    expect(screen.getByText('BI Group')).not.toBeNull()
  })

  it('leaves no empty row', () => {
    expect(renderWithIntl(<PartnerSeals partners={[]} />).container.innerHTML).toBe('')
  })
})
