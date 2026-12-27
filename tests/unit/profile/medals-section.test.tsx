import { act, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { ShareCardWords } from '@/components/profile/draw-share-card'
import type { MedalFacts } from '@/features/profile/medals'
import type { Viewer } from '@/lib/auth/viewer'
import ru from '../../../messages/ru.json'
import { renderWithIntl } from '../render'

// «Медали» on /me (P7-S13): the facts of the student who looks, and a page that stands without them.
const { getMedalFacts } = vi.hoisted(() => ({ getMedalFacts: vi.fn<(viewer: Viewer) => Promise<MedalFacts>>() }))
vi.mock('@/features/profile/medal-facts', () => ({ getMedalFacts }))
vi.mock('next-intl/server', async () => {
  const { createTranslator } = await import('next-intl')
  return {
    getTranslations: async (namespace: string) =>
      createTranslator({ locale: 'ru', messages: ru, namespace: namespace as 'home' }),
  }
})
const { MedalsLoading, MedalsSection } = await import('@/features/profile/components/medals-section')

const viewer = { id: 'me' } as Viewer
const words = { name: 'Аружан' } as ShareCardWords
const facts: MedalFacts = {
  confirmedActions: 4,
  confirmedHours: 21.5,
  submittedWorks: 0,
  reviewedWorks: 0,
  inTeam: false,
  hackathonSubmissions: 0,
  certificates: 4,
}
const show = async () => {
  renderWithIntl(<>{await MedalsSection({ viewer, words })}</>)
  await act(() => new Promise((done) => requestAnimationFrame(done)))
}

beforeEach(() => {
  localStorage.clear()
  getMedalFacts.mockReset().mockResolvedValue(facts)
})
afterEach(() => vi.restoreAllMocks())

describe('MedalsSection', () => {
  it('shows the grid, says that nobody else sees it, and celebrates what is reached', async () => {
    await show()
    expect(getMedalFacts).toHaveBeenCalledWith(viewer)
    expect(screen.getByTestId('me-medals').textContent).toContain(ru.home.medalsNote)
    const reached = screen.getAllByTestId('medal').filter((one) => one.dataset.earned === 'true')
    expect(reached.map((one) => one.dataset.key)).toEqual(['firstStep', 'hours10', 'firstCertificate'])
    const { firstStep, hours10, firstCertificate } = ru.home.medal
    expect(screen.getByTestId('medal-celebration').textContent).toContain(
      [firstStep, hours10, firstCertificate].join(', '),
    )
  })

  it('is left out when the facts cannot be read; the log gets the code and nobody', async () => {
    const logged = vi.spyOn(console, 'error').mockImplementation(() => {})
    getMedalFacts.mockRejectedValue(new Error('medals: 57014'))
    await show()
    expect(screen.queryByTestId('me-medals')).toBeNull()
    expect(screen.queryByTestId('medal-celebration')).toBeNull()
    expect(logged.mock.calls).toEqual([['[medals]', 'medals: 57014']])
  })

  it('keeps its place under its title while they are read', async () => {
    renderWithIntl(await MedalsLoading())
    expect(screen.getByRole('heading', { name: ru.home.medals })).toBeDefined()
    expect(screen.getByText(ru.home.medalsNote)).toBeDefined()
  })
})
