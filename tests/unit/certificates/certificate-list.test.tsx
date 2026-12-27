import { act, fireEvent, screen, within } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { CertificateItem, CertificateKind } from '@/features/certificates/types'
import ru from '../../../messages/ru.json'
import { renderWithIntl } from '../render'

// /me/certificates (P5 §6.2.12, P5-S20, docs/02 §7.15) [F4.1]: the segments, the cards and the sheet.
vi.mock('next/navigation', async (original) => ({
  ...(await original<object>()),
  useSearchParams: () => new URLSearchParams(window.location.search),
}))
const { CertificateList } = await import('@/features/certificates/components/certificate-list')

const t = ru.certificates
const certificate = (kind: CertificateKind, more: Partial<CertificateItem> = {}): CertificateItem => ({
  id: kind,
  code: 'QDM-7K2M-94XQ',
  kind,
  revoked: false,
  title: `О чём ${kind}`,
  hours: null,
  issuedOn: '14 декабря 2026 г.',
  school: 'Школа BINOM',
  partners: ['BI Group'],
  ...more,
})
const ALL = (['participation', 'project_defense', 'hackathon', 'volunteer_hours', 'award'] as const).map((kind) =>
  certificate(kind),
)
const cards = () => screen.queryAllByTestId('certificate-card').map((card) => card.dataset.id)
const show = (certificates: CertificateItem[], address = '/me/certificates') => {
  window.history.replaceState(null, '', address)
  return renderWithIntl(<CertificateList certificates={certificates} />)
}
const openFirst = async () => {
  await act(async () => void fireEvent.click(within(screen.getAllByTestId('certificate-card')[0]!).getByRole('button')))
  return screen.getByTestId<HTMLDialogElement>('certificate-sheet')
}
beforeEach(() => vi.clearAllMocks())

describe('the segments', () => {
  it.each([
    ['', ['participation', 'project_defense', 'hackathon', 'volunteer_hours', 'award']],
    ['?seg=volunteering', ['participation', 'volunteer_hours']],
    ['?seg=projects', ['project_defense']],
    ['?seg=hackathons', ['hackathon']],
    ['?seg=awards', ['participation', 'project_defense', 'hackathon', 'volunteer_hours', 'award']],
  ])('%s', (query, ids) => {
    show(ALL, `/me/certificates${query}`)
    expect(cards()).toEqual(ids)
  })

  it('are named as the prompt names them, and a tap writes the address', () => {
    show(ALL)
    expect(screen.getAllByRole('tab').map((tab) => tab.textContent)).toEqual([
      t.seg.all,
      t.seg.volunteer,
      t.seg.projects,
      t.seg.hackathons,
    ])
    fireEvent.click(screen.getByRole('tab', { name: t.seg.projects }))
    expect(window.location.search).toBe('?seg=projects')
    fireEvent.click(screen.getByRole('tab', { name: t.seg.hackathons }))
    expect(window.location.search).toBe('?seg=hackathons')
  })

  it('an empty one says so and keeps the others within reach', () => {
    show([certificate('award')], '/me/certificates?seg=projects')
    expect(screen.getByTestId('certificates-segment-empty').textContent).toBe(t.segEmpty)
    expect(screen.queryByTestId('certificates-list')).toBeNull()
    expect(screen.getAllByRole('tab')).toHaveLength(4)
  })
})

describe('the sheet', () => {
  it('says the kind, the title with the hours, the day, who has issued it, the code and that it is valid', async () => {
    show([certificate('volunteer_hours', { hours: 2.5 })])
    expect(screen.queryByTestId('certificate-sheet')).toBeNull()
    const sheet = await openFirst()
    expect(sheet.open).toBe(true)
    expect(within(sheet).getByRole('heading', { name: t.sheetTitle.volunteer_hours })).toBeTruthy()
    for (const text of [
      'О чём volunteer_hours · 2,5 ч',
      'Выдана 14 декабря 2026 г.',
      'QDM-7K2M-94XQ',
      t.status.issued,
      'Подтверждено: Школа BINOM',
    ])
      expect(sheet.textContent).toContain(text)
    const issuers = within(sheet).getByTestId('certificate-issuers')
    expect([...issuers.children].map((one) => one.textContent)).toEqual(['Школа BINOM', 'BI Group'])
    expect(sheet.textContent).not.toMatch(/PDF|QR/) // P7
  })

  it('a revoked one says what that means, and is confirmed by nobody', async () => {
    show([certificate('participation', { revoked: true })])
    const sheet = await openFirst()
    expect(within(sheet).getByText(t.status.revoked)).toBeTruthy()
    expect(sheet.textContent).toContain(t.revokedNote)
    expect(sheet.textContent).not.toContain('Подтверждено')
    expect(within(sheet).queryByText(t.status.issued)).toBeNull()
  })

  it('without a school and partners in its record it leaves them out', async () => {
    show([certificate('award', { school: '', partners: [] })])
    const sheet = await openFirst()
    expect(within(sheet).queryByTestId('certificate-issuers')).toBeNull()
    expect(sheet.textContent).not.toContain('Подтверждено')
    expect(sheet.textContent).toContain(t.status.issued)
  })
})
