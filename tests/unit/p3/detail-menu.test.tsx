import { act, fireEvent, screen, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { Toaster, ToastProvider } from '@/components/ui/toast'
import { DetailMenu } from '@/features/volunteer/components/detail-menu'
import { CopyAddress } from '@/features/volunteer/components/copy-address'
import ru from '../../../messages/ru.json'
import { renderWithIntl } from '../render'

const event = {
  id: 'i-1',
  title: 'Субботник',
  startsAt: '2026-12-19T05:00:00Z',
  endsAt: '2026-12-19T08:00:00Z',
  location: 'Парк',
}
const link = `${window.location.origin}/volunteer/i-1`
const writeText = vi.fn<(text: string) => Promise<void>>()
const share = vi.fn<(data: unknown) => Promise<void>>()
const show = (calendar = true) =>
  renderWithIntl(
    <ToastProvider>
      <DetailMenu event={event} calendar={calendar} />
      <CopyAddress address="Парк, вход со двора" />
      <Toaster />
    </ToastProvider>,
  )
const choose = async (id: string) => {
  fireEvent.click(screen.getByTestId('initiative-menu'))
  await act(async () => void fireEvent.click(screen.getByTestId(id)))
}

beforeEach(() => {
  vi.clearAllMocks()
  writeText.mockResolvedValue()
  vi.stubGlobal('navigator', Object.assign(Object.create(navigator), { clipboard: { writeText } }))
})
afterEach(() => vi.unstubAllGlobals())

describe('«···» of an action (docs/02 §7.7)', () => {
  it('copies the link where the browser cannot share', async () => {
    show()
    await choose('initiative-share')
    await waitFor(() => expect(writeText).toHaveBeenCalledExactlyOnceWith(link))
    expect(await screen.findByText(ru.ui.copied)).not.toBeNull()
  })

  it('shares where it can, and says nothing when the student changes their mind', async () => {
    share.mockRejectedValue(new DOMException('closed', 'AbortError'))
    Object.assign(navigator, { share })
    show()
    await choose('initiative-share')
    await waitFor(() => expect(share).toHaveBeenCalledExactlyOnceWith({ title: 'Субботник', url: link }))
    expect(writeText).not.toHaveBeenCalled()
    expect(screen.queryByTestId('toast')).toBeNull()
  })

  it('copies when sharing itself is refused', async () => {
    share.mockRejectedValue(new DOMException('no', 'NotAllowedError'))
    Object.assign(navigator, { share })
    show()
    await choose('initiative-share')
    await waitFor(() => expect(writeText).toHaveBeenCalledWith(link))
  })

  it('offers no calendar for an action that is over', () => {
    show(false)
    fireEvent.click(screen.getByTestId('initiative-menu'))
    expect(screen.queryByTestId('initiative-calendar')).toBeNull()
  })
})

it('the address is copied as it is written, and a refusal is said', async () => {
  show()
  fireEvent.click(screen.getByTestId('initiative-copy-address'))
  expect(await screen.findByText(ru.volunteer.detail.addressCopied)).not.toBeNull()
  expect(writeText).toHaveBeenCalledWith('Парк, вход со двора')
  writeText.mockRejectedValue(new Error('denied'))
  fireEvent.click(screen.getByTestId('initiative-copy-address'))
  expect(await screen.findByText(ru.errors.generic)).not.toBeNull()
})
