import { act, fireEvent, screen, waitFor, within } from '@testing-library/react'
import type { ComponentProps } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { Toaster, ToastProvider } from '@/components/ui/toast'
import type { finishHackathon as Finish } from '@/features/hackathons/actions'
import ru from '../../../messages/ru.json'
import { by, maybe, press, quietDesktop, toasts } from '../certificates/staff'
import { textOf } from '../p3/text-of'
import { inIntl, renderWithIntl } from '../render'

// «Итоги» of the organisers (P7-S4): the places, the question before, what is said after.
const finishHackathon = vi.fn<typeof Finish>()
vi.mock('@/features/hackathons/actions', () => ({ finishHackathon }))
const { ResultsPanel } = await import('@/components/hackathons/results-panel')

const r = ru.hackathons.results
const ID = '40000000-0000-4000-a000-000000000001'
const TEAMS = [
  { id: 'smart', name: 'Smart Astana', submitted: true },
  { id: 'aral', name: 'Аралим', submitted: true },
  { id: 'bala', name: 'Қала', submitted: true },
  { id: 'late', name: 'Без материалов', submitted: false },
]
type Props = ComponentProps<typeof ResultsPanel>
const page = (over: Partial<Props> = {}) => (
  <ToastProvider>
    <ResultsPanel hackathonId={ID} finished={false} teams={TEAMS} leftOut={0} results={[]} {...over} />
    <Toaster />
  </ToastProvider>
)
const show = (over?: Partial<Props>) => renderWithIntl(page(over))
const answers = (issued: number, total: number, leftOut = 0) =>
  finishHackathon.mockResolvedValue({ ok: true, data: { issued, total, leftOut } })

const field = (place: number) => by(`organiser-place-${place}`)
const list = () => screen.getAllByRole<HTMLInputElement>('radio')
/** Takes the option with this name in the list of a place */
const choose = async (place: number, name: string) => {
  await press(`organiser-place-${place}`)
  await act(async () => void fireEvent.click(screen.getByRole('radio', { name: new RegExp(`^${name}`) })))
}
const ask = () => press('organiser-finish')
const finish = () => press('organiser-finish-confirm')
const question = () => textOf(maybe('organiser-finish-sheet'))

beforeEach(() => {
  vi.resetAllMocks()
  quietDesktop()
  answers(8, 8)
})
afterEach(() => vi.restoreAllMocks())

describe('the places', () => {
  it('every place may stay empty; a team without materials is in the list, but not to be chosen', async () => {
    show()
    expect([1, 2, 3].map((place) => textOf(field(place)))).toEqual([r.noTeam, r.noTeam, r.noTeam])
    await press('organiser-place-1')
    expect(list().map((input) => [textOf(input.closest('label')), input.disabled])).toEqual([
      [r.noTeam, false],
      ['Smart Astana', false],
      ['Аралим', false],
      ['Қала', false],
      [`Без материалов${r.noSubmission}`, true],
    ])
    await choose(1, 'Без материалов')
    expect(textOf(field(1))).toBe(r.noTeam)
  })

  it('a team has one place: the later one is marked, gets the focus, and nothing is asked before that', async () => {
    show()
    await choose(1, 'Smart Astana')
    await choose(3, 'Smart Astana')
    expect([field(1), field(3)].map((one) => one.dataset.invalid)).toEqual([undefined, 'true'])
    expect(textOf(by('organiser-places'))).toContain(r.duplicate)
    await ask()
    await waitFor(() => expect(document.activeElement).toBe(field(3)))
    expect(maybe('organiser-finish-sheet')).toBeNull()
    await choose(3, 'Аралим')
    await ask()
    expect(maybe('organiser-finish-sheet')).not.toBeNull()
  })

  it('a team whose materials are gone meanwhile loses its place', async () => {
    const { rerender } = show()
    await choose(1, 'Smart Astana')
    rerender(inIntl(page({ teams: TEAMS.map((team) => ({ ...team, submitted: team.id !== 'smart' })) })))
    expect(textOf(field(1))).toBe(r.noTeam)
    await ask()
    await finish()
    expect(finishHackathon.mock.calls).toEqual([[{ hackathonId: ID, places: {} }]])
  })
})

describe('the question', () => {
  it('names who gets what, the empty place too, and those who are left out', async () => {
    show({ leftOut: 2 })
    await choose(2, 'Smart Astana')
    await choose(1, 'Қала')
    await ask()
    expect(finishHackathon).not.toHaveBeenCalled()
    expect(question()).toContain(r.confirmBody)
    expect(textOf(by('organiser-question-places'))).toBe(`1 местоҚала2 местоSmart Astana3 место${r.noTeam}`)
    expect(question()).toContain('2 участника останутся без грамоты')
  })

  it('without a place says so in one sentence, and nothing about people when nobody is left out', async () => {
    show()
    await ask()
    expect(textOf(by('organiser-question-places'))).toBe(r.noPlaces)
    expect(question()).not.toMatch(/без грамоты/)
  })

  it('when no team has handed in anything there are no places, and other words', async () => {
    answers(0, 0)
    show({ teams: [TEAMS[3]!] })
    expect(textOf(by('organiser-no-materials'))).toBe(r.empty)
    expect(maybe('organiser-place-1')).toBeNull()
    expect(textOf(by('organiser-finish'))).toBe(r.finishEmpty)
    await ask()
    expect(question()).toContain(r.confirmBodyEmpty)
    await finish()
    expect(finishHackathon.mock.calls).toEqual([[{ hackathonId: ID, places: {} }]])
    expect(toasts()).toEqual([ru.hackathons.organiser.statusChanged]) // not «Грамоты выданы: 0»
  })
})

describe('finishing', () => {
  it('sends the places once for two taps and says how many certificates were issued', async () => {
    let answer: () => void = () => {}
    finishHackathon.mockReturnValue(
      new Promise((resolve) => (answer = () => resolve({ ok: true, data: { issued: 8, total: 8, leftOut: 0 } }))),
    )
    show()
    await choose(1, 'Smart Astana')
    await choose(3, 'Аралим')
    await ask()
    await finish()
    await finish()
    expect(finishHackathon.mock.calls).toEqual([[{ hackathonId: ID, places: { '1': 'smart', '3': 'aral' } }]])
    await act(async () => answer())
    expect([maybe('organiser-finish-sheet'), toasts()]).toEqual([null, ['Грамоты выданы: 8']])
  })

  it('a second press issues nothing new and names all of them', async () => {
    answers(0, 8)
    show()
    await ask()
    await finish()
    expect(toasts()).toEqual(['Грамоты выданы: 8'])
  })

  it('a colleague with other places was faster: the question closes, theirs are on the page', async () => {
    finishHackathon.mockResolvedValue({ ok: false, error: { key: 'hackathons.results.final' } })
    show()
    await choose(1, 'Smart Astana')
    await ask()
    await finish()
    expect([maybe('organiser-finish-sheet'), toasts()]).toEqual([null, [r.final]])
  })

  it('any other answer leaves the question open', async () => {
    finishHackathon.mockResolvedValue({ ok: false, error: { key: 'errors.generic' } })
    show()
    await ask()
    await finish()
    expect([maybe('organiser-finish-sheet') !== null, toasts()]).toEqual([true, [ru.errors.generic]])
  })
})

describe('afterwards', () => {
  const RESULTS = [
    { rank: 1, team: 'Smart Astana' },
    { rank: 3, team: 'Аралим' },
  ]
  it('the places are only read, those that were given', () => {
    show({ finished: true, results: RESULTS })
    expect(within(by('organiser-results')).getAllByRole('listitem').map(textOf)).toEqual([
      '1 местоSmart Astana',
      '3 местоАралим',
    ])
    expect([maybe('organiser-finish'), maybe('organiser-place-1'), maybe('organiser-left-out')]).toEqual([
      null,
      null,
      null,
    ])
  })
  it('or a sentence that there are none', () => {
    show({ finished: true })
    expect(textOf(by('organiser-results'))).toBe(r.noPlaces)
  })

  it('whom the answer has left out is still said when the page has changed', async () => {
    answers(4, 4, 1)
    const { rerender } = show({ leftOut: 1 })
    await ask()
    await finish()
    rerender(inIntl(page({ finished: true, results: RESULTS, leftOut: 1 })))
    expect(textOf(by('organiser-left-out'))).toContain('1 участник останется без грамоты')
  })
})
