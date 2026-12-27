import { screen, within } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { CampaignList } from '@/features/launch/components/admin/campaign-list'
import { SchoolCampaigns } from '@/features/launch/components/admin/school-campaigns'
import type { CampaignListItem } from '@/features/launch/types'
import ru from '../../../messages/ru.json'
import { renderWithIntl } from '../render'
import { listItem } from './admin-samples'

const t = ru.launch.admin
/** On a phone the rows are to be seen, on a wide screen the table: both are in the page */
const words = (element: Element) => element.textContent!.replaceAll('\u00a0', ' ')
const rowOf = () => words(screen.getAllByTestId('campaign-row')[0]!)
const cellsOf = () => within(screen.getByTestId('campaigns-table')).getAllByRole('cell').map(words)

describe('the list of campaigns (P6-S1)', () => {
  it('says what a campaign is called, its address, its school, where it stands and how many coupons are out', () => {
    renderWithIntl(<CampaignList campaigns={[listItem()]} />)
    const rows = screen.getAllByTestId('campaign-row')
    expect(rows.map((row) => row.dataset.id)).toEqual([listItem().id, listItem().id])
    expect(within(rows[0]!).getByRole('link').getAttribute('href')).toBe('/admin/campaigns/binom')
    for (const word of ['Запуск в BINOM', '/go/binom · BINOM', '132 / 300', t.statusLive, t.modeTest, t.stateOpen])
      expect(rowOf()).toContain(word)
    expect(cellsOf()).toEqual(['/go/binom', 'BINOM', `${t.statusLive}${t.modeTest}${t.stateOpen}`, '132 / 300'])
    expect(screen.getByRole('rowheader').querySelector('a')!.getAttribute('href')).toBe('/admin/campaigns/binom')
  })

  it.each<[CampaignListItem['state'], CampaignListItem['status'], string | null]>([
    ['open', 'live', t.stateOpen],
    ['not_started', 'live', t.stateNotStarted],
    ['paused', 'live', ru.launch.screen.paused],
    ['out_of_stock', 'live', ru.launch.go.outOfStockTitle],
    ['issuing_ended', 'live', ru.launch.go.endedTitle],
    ['stopped', 'closed', null],
    ['not_found', 'draft', null],
  ])('%s: what students meet', (state, status, word) => {
    renderWithIntl(<CampaignList campaigns={[listItem({ state, status, mode: 'live' })]} />)
    const pill = { live: t.statusLive, closed: t.statusClosed, draft: t.statusDraft }[status]
    expect(cellsOf()[2]).toBe(`${pill}${t.modeLive}${word ?? ''}`)
    expect(rowOf()).not.toMatch(/undefined|null/)
  })

  it('without a limit there is only the number of coupons', () => {
    renderWithIntl(<CampaignList campaigns={[listItem({ max: null })]} />)
    expect(cellsOf().at(-1)).toBe('132')
  })

  it('none yet: the school hub says who makes them', () => {
    renderWithIntl(<SchoolCampaigns campaigns={[]} />)
    const section = screen.getByTestId('school-campaigns')
    expect(within(section).getByRole('heading', { name: ru.teacher.school.campaigns })).toBeTruthy()
    const empty = within(section).getByTestId('campaigns-empty').textContent
    expect(empty).toContain(t.empty)
    expect(empty).toContain('Qadam')
    expect(empty).not.toContain('{brand}')
  })
})
