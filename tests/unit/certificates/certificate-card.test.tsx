import { fireEvent, screen, within } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { CERTIFICATE_ART, CertificateCard, CertificatePicture } from '@/components/certificates/certificate-card'
import type { CertificateItem } from '@/features/certificates/types'
import ru from '../../../messages/ru.json'
import { inIntl, renderWithIntl } from '../render'

// docs/02 §5.7.6 and §7.15 [F4.1], P5-S10.
const t = ru.certificates
const certificate: CertificateItem = {
  id: 'c1',
  code: 'QDM-7K2M-94XQ',
  kind: 'project_defense',
  revoked: false,
  title: 'Качество воды в реке Есиль',
  hours: null,
  place: null,
  issuedOn: '18 декабря 2026 г.',
  school: 'BINOM School',
  partners: [],
}
const card = () => screen.getByTestId('certificate-card')
const tick = () => within(card()).queryByText(ru.ui.verified)

describe('CertificateCard', () => {
  it('says what it is for, its title, its day and its code, with the tick of a valid one', () => {
    renderWithIntl(<CertificateCard certificate={certificate} />)
    expect(card().dataset.id).toBe('c1')
    expect(screen.getByRole('heading', { level: 3, name: certificate.title })).toBeTruthy()
    for (const text of [t.kind.project_defense, certificate.issuedOn, certificate.code])
      expect(within(card()).getByText(text)).toBeTruthy()
    expect(tick()).toBeTruthy()
    expect(screen.queryByText(t.status.revoked)).toBeNull()
  })

  it('a revoked one says so and has no tick', () => {
    renderWithIntl(<CertificateCard certificate={{ ...certificate, revoked: true }} />)
    expect(screen.getByText(t.status.revoked)).toBeTruthy()
    expect(tick()).toBeNull()
  })

  it('opens its details with one button that is called like the certificate', () => {
    const open = vi.fn()
    renderWithIntl(<CertificateCard certificate={certificate} onOpen={open} as="li" titleAs="h2" />)
    const button = screen.getByRole('button', { name: certificate.title })
    expect(button.getAttribute('aria-haspopup')).toBe('dialog')
    expect(button.querySelector('h2')).toBeNull() // the heading stays one for a screen reader
    fireEvent.click(button)
    expect(open).toHaveBeenCalledOnce()
    expect(card().parentElement!.tagName).toBe('LI')
  })

  it('without details there is nothing to press', () => {
    renderWithIntl(<CertificateCard certificate={certificate} />)
    expect(screen.queryByRole('button')).toBeNull()
  })

  it('two cards of one title have two names of their own', () => {
    renderWithIntl(
      <>
        <CertificateCard certificate={certificate} onOpen={() => {}} />
        <CertificateCard certificate={{ ...certificate, id: 'c2' }} onOpen={() => {}} />
      </>,
    )
    const ids = screen.getAllByRole('heading').map((h) => h.id)
    expect(new Set(ids).size).toBe(2)
    expect(screen.getAllByRole('button').map((b) => b.getAttribute('aria-labelledby'))).toEqual(ids)
  })
})

describe('CertificatePicture', () => {
  it.each(Object.entries(CERTIFICATE_ART))('%s has its own picture, which is safe on violet: %s', (kind, art) => {
    const { container } = renderWithIntl(
      <CertificatePicture certificate={{ ...certificate, kind: kind as CertificateItem['kind'] }} titleAs="p" />,
    )
    const image = container.querySelector('img')!
    expect(decodeURIComponent(image.src)).toContain(art)
    expect(image.alt).toBe('')
    expect(screen.queryByRole('heading')).toBeNull() // the sheet has the title of its own
  })

  it('cuts a long title only as one of many', () => {
    const { rerender } = renderWithIntl(<CertificatePicture certificate={certificate} />)
    const title = () => screen.getByText(certificate.title).className
    expect(title()).not.toContain('line-clamp')
    rerender(inIntl(<CertificatePicture certificate={certificate} short />))
    expect(title()).toContain('line-clamp-2')
  })
})
