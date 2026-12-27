import { act, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { Toaster, ToastProvider } from '@/components/ui/toast'
import ru from '../../../messages/ru.json'
import { inIntl } from '../render'

// «Повторить» on /verify/[code], for a check that got no answer (P7-S2, docs/02 §7.16) [F4.3]
const refresh = vi.fn()
vi.mock('next/navigation', async (original) => ({ ...(await original<object>()), useRouter: () => ({ refresh }) }))
const { CheckAgain } = await import('@/features/certificates/components/check-again')

/** The page after the check: with an answer the button goes */
const page = (answered = false) =>
  inIntl(
    <ToastProvider>
      <main>
        <h1>{answered ? 'Answer' : 'None'}</h1>
        {!answered && <CheckAgain />}
      </main>
      <Toaster />
    </ToastProvider>,
  )
const press = () => act(async () => void fireEvent.click(screen.getByTestId('verify-again')))

beforeEach(() => vi.clearAllMocks())
afterEach(() => vi.restoreAllMocks())

it('asks the server once more', async () => {
  render(page())
  await press()
  expect(refresh).toHaveBeenCalledTimes(1)
})

it('without a network the page stays and says why', async () => {
  vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(false)
  render(page())
  await press()
  expect(refresh).not.toHaveBeenCalled()
  expect(screen.getByTestId('toast').textContent).toContain(ru.ui.offlineAction)
})

it('with a good answer the button goes, and the keyboard carries on from the heading', async () => {
  const { rerender } = render(page())
  screen.getByTestId('verify-again').focus()
  await press()
  rerender(page(true))
  await act(() => new Promise<void>((done) => requestAnimationFrame(() => done())))
  expect(document.activeElement).toBe(screen.getByRole('heading', { name: 'Answer' }))
})
