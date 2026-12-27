import { act, fireEvent, render, screen, within } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { ToastProvider } from '@/components/ui/toast'
import type { CertificateItem, CertificateKind } from '@/features/certificates/types'
import ru from '../../../messages/ru.json'
import { inIntl } from '../render'

// /me/certificates (P5 §6.2.12, P5-S20, P7 §6, docs/02 §7.15) [F4.1]: the segments, the cards and the sheet.
vi.mock('next/navigation', async (original) => ({
  ...(await original<object>()),
  useSearchParams: () => new URLSearchParams(window.location.search),
  useRouter: () => ({ refresh: vi.fn() }),
}))
vi.mock('@/features/certificates/actions', () => ({ getVerifyQrSvg: vi.fn() }))
const { CertificateList } = await import('@/features/certificates/components/certificate-list')

const t = ru.certificates
const certificate = (kind: CertificateKind, more: Partial<CertificateItem> = {}): CertificateItem => ({
  id: kind,
  code: 'QDM-7K2M-94XQ',
  kind,
  revoked: false,
  title: `О чём ${kind}`,
  hours: null,
  place: null,
  issuedOn: '14 декабря 2026 г.',
  school: 'Школа BINOM',
  partners: [
    { name: 'Школа BINOM', sealUrl: 'https://files.test/binom.png' },
    { name: 'BI Group', sealUrl: null },
  ],
  ...more,
})
const ALL = (['participation', 'project_defense', 'hackathon', 'volunteer_hours', 'award'] as const).map((kind) =>
  certificate(kind),
)
const cards = () => screen.queryAllByTestId('certificate-card').map((card) => card.dataset.id)
const page = (certificates: CertificateItem[]) =>
  inIntl(
    <ToastProvider>
      <CertificateList certificates={certificates} />
    </ToastProvider>,
  )
const show = (certificates: CertificateItem[], address = '/me/certificates') => {
  window.history.replaceState(null, '', address)
  return render(page(certificates))
}
const openFirst = async () => {
  await act(async () => void fireEvent.click(within(screen.getAllByTestId('certificate-card')[0]!).getByRole('button')))
  return screen.getByTestId<HTMLDialogElement>('certificate-sheet')
}
/** Without the «Закрыть» of the sheet */
const BUTTONS = '[data-testid^=certificate-][data-variant]'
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
    // The seal of the school, and the name of a partner that has none
    const [school, partner] = [...within(sheet).getByTestId('certificate-issuers').children]
    expect(school!.querySelector('img')!.alt).toBe('Печать Школа BINOM')
    expect(partner!.textContent).toBe('BI Group')
  })

  it('a valid one offers its file as the one ink button, then the link and the QR', async () => {
    show([certificate('hackathon')])
    const sheet = await openFirst()
    const buttons = [...sheet.querySelectorAll<HTMLElement>(BUTTONS)].map((one) => [
      one.dataset.variant,
      one.textContent,
    ])
    expect(buttons).toEqual([
      ['ink', t.download],
      ['soft', t.copyLink],
      ['ghost', t.showQr],
    ])
    expect(within(sheet).getByTestId('certificate-pdf').getAttribute('href')).toBe(
      '/api/certificates/QDM-7K2M-94XQ/pdf?lang=ru',
    )
  })

  it('an award for the winners of a hackathon says their place', async () => {
    show([certificate('award', { title: 'Smart Astana 2026', place: 1 })])
    expect((await openFirst()).textContent).toContain('Smart Astana 2026 · 1 место')
  })

  it('a revoked one says what that means, is confirmed by nobody and has nothing to pass on', async () => {
    show([certificate('participation', { revoked: true })])
    const sheet = await openFirst()
    expect(within(sheet).getByText(t.revokedPill)).toBeTruthy()
    expect(sheet.textContent).toContain(t.revokedNote)
    expect(sheet.textContent).not.toContain('Подтверждено')
    expect(within(sheet).queryByText(t.status.issued)).toBeNull()
    expect(sheet.querySelector(BUTTONS)).toBeNull()
    expect(sheet.querySelector('a')).toBeNull()
  })

  it('revoked while its sheet is open: the sheet says so, takes the buttons away and keeps the keyboard', async () => {
    const { rerender } = show([certificate('award')])
    const sheet = await openFirst()
    within(sheet).getByTestId('certificate-pdf').focus()
    rerender(page([certificate('award', { revoked: true })]))
    expect(sheet.open).toBe(true)
    expect(within(sheet).getByText(t.revokedPill)).toBeTruthy()
    expect(within(sheet).queryByTestId('certificate-pdf')).toBeNull()
    expect(document.activeElement).toBe(within(sheet).getByRole('region'))
  })

  it('without a school and partners in its record it leaves them out', async () => {
    show([certificate('award', { school: '', partners: [] })])
    const sheet = await openFirst()
    expect(within(sheet).queryByTestId('certificate-issuers')).toBeNull()
    expect(sheet.textContent).not.toContain('Подтверждено')
    expect(sheet.textContent).toContain(t.status.issued)
  })
})
