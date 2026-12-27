import { screen, within } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { MedalGrid } from '@/components/profile/medal-grid'
import { medalsFrom, type MedalFacts } from '@/features/profile/medals'
import ru from '../../../messages/ru.json'
import { renderWithIntl } from '../render'

// «Медали» (P7-S13, docs/02 §5.6.16): reached ones in colour, the others faint, the next one as a plain fact.
const names = ru.home.medal
const nothing: MedalFacts = {
  confirmedActions: 0,
  confirmedHours: 0,
  submittedWorks: 0,
  reviewedWorks: 0,
  inTeam: false,
  hackathonSubmissions: 0,
  certificates: 0,
}
const everything: MedalFacts = {
  confirmedActions: 30,
  confirmedHours: 140.5,
  submittedWorks: 4,
  reviewedWorks: 3,
  inTeam: true,
  hackathonSubmissions: 1,
  certificates: 9,
}
const show = (facts: Partial<MedalFacts>) => renderWithIntl(<MedalGrid {...medalsFrom({ ...nothing, ...facts })} />)
const tiles = () => within(screen.getByTestId('medals')).getAllByTestId('medal')
const tile = (key: string) => tiles().find((one) => one.dataset.key === key)!
/** What a screen reader says: without what is hidden from it */
const said = (element: HTMLElement) => {
  const copy = element.cloneNode(true) as HTMLElement
  for (const hidden of copy.querySelectorAll('[aria-hidden="true"]')) hidden.remove()
  return copy.textContent
}

describe('MedalGrid', () => {
  it('has the ten milestones under their names, in the order of docs/01 §9.3', () => {
    show(everything)
    expect(tiles().map((one) => [one.dataset.key, said(one)])).toEqual(Object.entries(names))
    expect(tiles().every((one) => one.dataset.earned === 'true')).toBe(true)
  })

  it('shows a reached medal in colour, and its picture says nothing of its own', () => {
    show({ confirmedActions: 3, confirmedHours: 10 })
    const picture = tile('hours10').querySelector('img')!
    expect([picture.alt, tile('hours10').innerHTML.includes('art-off')]).toEqual(['', false])
  })

  it('shows the others faint, and says in words that they are still to come', () => {
    show({ confirmedActions: 3, confirmedHours: 10 })
    const locked = tile('hours50')
    expect([locked.dataset.earned, locked.innerHTML.includes('art-off')]).toEqual(['false', true])
    expect(within(locked).getByText('50 часов').getAttribute('aria-hidden')).toBe('true')
    expect(said(locked)).toBe(ru.home.medalLocked.replace('{name}', names.hours50))
  })

  it.each<[Partial<MedalFacts>, keyof typeof names]>([
    [{}, 'firstStep'],
    [{ confirmedActions: 4, confirmedHours: 12 }, 'hours25'],
    [{ confirmedActions: 40, confirmedHours: 99.5 }, 'hours100'],
    [{ confirmedActions: 40, confirmedHours: 101 }, 'sent'],
  ])('%o: names one next medal as a plain fact, without how much is missing', (facts, key) => {
    show(facts)
    const next = tiles().filter((one) => one.textContent!.startsWith('Следующая: '))
    expect(next.map((one) => [one.dataset.key, one.textContent])).toEqual([[key, `Следующая: ${names[key]}`]])
  })

  it('announces nothing when all of them are reached', () => {
    show(everything)
    expect(screen.getByTestId('medals').textContent).not.toContain('Следующая')
  })
})
