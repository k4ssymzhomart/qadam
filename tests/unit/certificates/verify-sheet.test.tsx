import { act, fireEvent, screen, within } from '@testing-library/react'
import { redirect } from 'next/navigation'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { VerifySheet, type VerifyAction } from '@/components/certificates/verify-sheet'
import { Toaster, ToastProvider } from '@/components/ui/toast'
import { parseChecks, savedChecks } from '@/features/certificates/recent-checks'
import type { VerifyView } from '@/features/certificates/staff-types'
import ru from '../../../messages/ru.json'
import { Navigates, renderWithIntl } from '../render'
import { broken, CODE, limited, revoked, unknown, valid } from './views'

// «Проверить грамоту» in the portfolio that a committee reads (J-11, P7-S2) [F4.3].
const verify = vi.fn<VerifyAction>()
const says = (view: VerifyView) => verify.mockResolvedValue({ ok: true, data: view })
/** Every test lets it answer in the end: React holds back the next action until the last one is over. */
function waits() {
  let answer: (view: VerifyView) => void = () => {}
  verify.mockReturnValue(new Promise((resolve) => (answer = (data) => resolve({ ok: true, data }))))
  return (view: VerifyView) => answer(view)
}
const maybe = (id: string) => screen.queryByTestId(id)
const press = (id: string) => act(async () => void fireEvent.click(screen.getByTestId(id)))
const sheet = () => screen.getByTestId('verify-sheet') as HTMLDialogElement
const status = () => maybe('verify-result')?.dataset.status
const remembered = () => parseChecks(savedChecks()).map((one) => [one.code, one.status])
const show = () =>
  renderWithIntl(
    <ToastProvider>
      <Navigates>
        <VerifySheet code={CODE} title="Чистый двор" verify={verify} />
      </Navigates>
      <Toaster />
    </ToastProvider>,
  )

beforeEach(() => {
  vi.resetAllMocks()
  localStorage.clear()
})
afterEach(() => vi.restoreAllMocks())

it('the button is quiet and names the certificate', () => {
  show()
  const button = screen.getByRole('button', { name: `${ru.verify.check} «Чистый двор»` })
  expect([button.dataset.variant, button.getAttribute('aria-haspopup')]).toEqual(['soft', 'dialog'])
  expect(verify).not.toHaveBeenCalled()
})

it('opens at once, waits in the shape of the answer, says it and puts it on the list', async () => {
  const answer = waits()
  show()
  await press('committee-verify')
  expect(verify.mock.calls).toEqual([[{ code: CODE }]])
  expect([sheet().open, status(), within(sheet()).getAllByTestId('skeleton').length]).toEqual([true, undefined, 2])
  expect(remembered()).toEqual([])
  await act(async () => answer(valid))
  expect(within(sheet()).getByRole('heading', { level: 2 }).textContent).toBe(ru.verify.resultTitle)
  expect(within(sheet()).getByRole('heading', { level: 3 }).textContent).toBe(ru.verify.valid)
  expect(sheet().textContent).toContain('Аружан С.')
  expect(within(sheet()).queryByTestId('skeleton')).toBeNull()
  expect(remembered()).toEqual([[CODE, 'valid']])
})

it.each([
  [revoked, 'revoked'],
  [unknown, 'not_found'],
])('says that it is %s, and remembers it', async (view, kept) => {
  says(view)
  show()
  await press('committee-verify')
  expect(status()).toBe(kept)
  expect(maybe('verify-again')).toBeNull()
  expect(remembered()).toEqual([[CODE, kept]])
})

it.each([
  ['too many checks', () => says(limited), ru.verify.rateLimited],
  ['the database fails', () => says(broken), ru.errors.load],
  [
    'the action refuses',
    () => verify.mockResolvedValue({ ok: false, error: { key: 'errors.forbidden' } }),
    ru.errors.load,
  ],
  ['no network', () => verify.mockRejectedValue(new TypeError('Failed to fetch')), ru.errors.load],
])('%s: the sheet says so, remembers nothing and asks once more', async (_, fails, words) => {
  fails()
  show()
  await press('committee-verify')
  expect(within(sheet()).getByRole('heading', { level: 3 }).textContent).toBe(words)
  expect(remembered()).toEqual([])
  expect(maybe('toast')).toBeNull() // said once
  says(valid)
  await press('verify-again')
  expect([status(), verify.mock.calls.length]).toEqual(['valid', 2])
  expect(remembered()).toHaveLength(1)
})

it('every opening is a new check: the last answer does not stand there meanwhile', async () => {
  says(valid)
  show()
  await press('committee-verify')
  fireEvent.click(within(sheet()).getByRole('button', { name: ru.ui.close }))
  const answer = waits()
  await press('committee-verify')
  expect([verify.mock.calls.length, status()]).toEqual([2, undefined])
  await act(async () => answer(revoked))
  expect(status()).toBe('revoked')
})

it('without a connection nothing opens, and a word says why', async () => {
  vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(false)
  show()
  await press('committee-verify')
  expect(verify).not.toHaveBeenCalled()
  expect(maybe('verify-sheet')).toBeNull()
  expect(screen.getByTestId('toast').textContent).toContain(ru.ui.offlineAction)
})

it('the session is over: on to the login', async () => {
  const caught = vi.spyOn(console, 'error').mockImplementation(() => {})
  verify.mockImplementation(async () => redirect('/login'))
  show()
  await press('committee-verify')
  expect(await screen.findByTestId('next-page')).not.toBeNull()
  caught.mockRestore()
})
