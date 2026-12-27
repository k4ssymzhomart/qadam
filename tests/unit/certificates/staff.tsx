import { act, fireEvent, screen } from '@testing-library/react'
import type { ReactElement } from 'react'
import { vi } from 'vitest'
import { Toaster, ToastProvider } from '@/components/ui/toast'
import type { StaffCertificate } from '@/features/certificates/staff-types'
import { textOf } from '../p3/text-of'
import { renderWithIntl } from '../render'

/** A certificate as the staff see it: 2 hours, given today, by the reader of the list */
export const certificate = (over: Partial<StaffCertificate> = {}): StaffCertificate => ({
  code: 'QDM-7K4M-2F9X',
  kind: 'volunteer_hours',
  title: 'Чистый двор',
  student: 'Сейткали Аружан Ерлановна',
  nameChanged: false,
  nameNow: null,
  issuedOn: '27 декабря 2026 г.',
  revoked: false,
  replaced: false,
  hours: 2,
  bookedHours: 2,
  can: { revoke: true, reissue: true, reinstate: false },
  correctUntil: '3 янв., 06:15',
  ...over,
})
export const award = (over: Partial<StaffCertificate> = {}) =>
  certificate({
    code: 'QDM-CYGR-9JPK',
    kind: 'award',
    title: 'За лучший доклад',
    hours: null,
    bookedHours: null,
    ...over,
  })

/** What was brought into view; jsdom has no such function */
export const shown = vi.fn<(element: Element) => void>()

/** The menu as a popover, and sheets that close without their motion */
export const quietDesktop = () => {
  shown.mockClear()
  Element.prototype.scrollIntoView = function (this: Element) {
    shown(this)
  }
  return vi.spyOn(window, 'matchMedia').mockImplementation(
    (media) =>
      ({
        matches: /min-width|reduce\)/.test(media),
        media,
        addEventListener: () => {},
        removeEventListener: () => {},
      }) as unknown as MediaQueryList,
  )
}

export const withToasts = (ui: ReactElement) =>
  renderWithIntl(
    <ToastProvider>
      {ui}
      <Toaster />
    </ToastProvider>,
  )
export const by = <E extends HTMLElement = HTMLElement>(id: string) => screen.getByTestId<E>(id)
export const maybe = (id: string) => screen.queryByTestId(id)
export const press = (id: string) => act(async () => void fireEvent.click(by(id)))
export const type = (id: string, value: string) => fireEvent.change(by(id), { target: { value } })
/** What is said on the page or in an open sheet */
export const toasts = () =>
  [...screen.queryAllByTestId('toast'), ...screen.queryAllByTestId('sheet-message')].map(textOf)
