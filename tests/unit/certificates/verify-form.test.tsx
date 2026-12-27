import { act, fireEvent, screen } from '@testing-library/react'
import { redirect } from 'next/navigation'
import type { ComponentProps } from 'react'
import { beforeEach, expect, it, vi } from 'vitest'
import { ToastProvider, Toaster } from '@/components/ui/toast'
import type { ActionResult } from '@/lib/errors'
import ru from '../../../messages/ru.json'
import { textOf } from '../p3/text-of'
import { Navigates, renderWithIntl } from '../render'

// P5-S21 [F4.3], docs/02 §7.16: one field, and the page of the certificate.
const goToCertificate = vi.fn<(input: unknown) => Promise<ActionResult>>()
vi.mock('@/features/certificates/actions', () => ({ goToCertificate }))
const { VerifyForm } = await import('@/features/certificates/components/verify-form')

const by = (id: string) => screen.getByTestId(id)
const field = () => by('verify-code-input') as HTMLInputElement
const show = (props: ComponentProps<typeof VerifyForm> = {}) =>
  renderWithIntl(
    <ToastProvider>
      <Navigates>
        <VerifyForm {...props} />
      </Navigates>
      <Toaster />
    </ToastProvider>,
  )
const send = async (typed: string) => {
  fireEvent.change(field(), { target: { value: typed } })
  await act(async () => void fireEvent.submit(field().closest('form')!))
}
const NO_CODE = { ok: false, error: { key: 'verify.wrongFormat', field: 'code' } } as const

beforeEach(() => {
  goToCertificate.mockReset().mockResolvedValue({ ok: true, data: undefined })
})

it('has a name, an example and one ink button; sent before the page has started, /verify gets the code', () => {
  show()
  expect(screen.getByLabelText(ru.verify.codeLabel)).toBe(field())
  expect(field().placeholder).toBe('QDM-XXXX-XXXX')
  expect([by('verify-submit').dataset.variant, by('verify-submit').textContent]).toEqual(['ink', ru.verify.submit])
  const { method, action } = field().closest('form')!
  expect([method, new URL(action).pathname, field().name]).toEqual(['get', '/verify', 'code']) // P7 §6
})

it('a code from the address stands in the field, with what is wrong with it until it is changed', async () => {
  goToCertificate.mockResolvedValue(NO_CODE)
  show({ typed: 'qdm7f3k9x2m', problem: ru.verify.notFound })
  expect(field().value).toBe('QDM-7F3K-9X2M')
  expect(screen.getByText(ru.verify.notFound)).not.toBeNull()
  fireEvent.change(field(), { target: { value: 'QDM-7F3K-9X2N' } })
  expect(screen.queryByText(ru.verify.notFound)).toBeNull()
  expect(field().getAttribute('aria-invalid')).not.toBe('true')
  // What the server says about it now stands instead
  await act(async () => void fireEvent.submit(field().closest('form')!))
  expect(screen.getByText(ru.verify.wrongFormat)).not.toBeNull()
})

it('leads to the page of the certificate', async () => {
  goToCertificate.mockImplementation(async () => redirect('/verify/QDM-7F3K-9X2M'))
  const caught = vi.spyOn(console, 'error').mockImplementation(() => {})
  show()
  await send('qdm 7f3k-9x2m')
  expect(goToCertificate.mock.calls).toEqual([[{ code: 'QDM-7F3K-9X2M' }]])
  expect(by('next-page')).not.toBeNull()
  caught.mockRestore()
})

it('a code that is none stays in the field, with the reason and the focus; typing takes the reason away', async () => {
  goToCertificate.mockResolvedValue(NO_CODE)
  show()
  await send('QDM-7F3K')
  expect(field().getAttribute('aria-invalid')).toBe('true')
  expect(document.getElementById(field().getAttribute('aria-describedby')!.split(' ')[0]!)).not.toBeNull()
  expect(screen.getByText(ru.verify.wrongFormat)).not.toBeNull()
  expect(document.activeElement).toBe(field())
  expect(field().value).toBe('QDM-7F3K')
  fireEvent.change(field(), { target: { value: 'QDM-7F3K-9' } })
  expect(screen.queryByText(ru.verify.wrongFormat)).toBeNull()
})

it('without a connection it says so and keeps the code', async () => {
  const online = vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(false)
  show()
  await send('QDM-7F3K-9X2M')
  expect(goToCertificate).not.toHaveBeenCalled()
  expect(textOf(by('toast'))).toContain(ru.ui.offlineAction)
  expect(field().value).toBe('QDM-7F3K-9X2M')
  online.mockRestore()
})
