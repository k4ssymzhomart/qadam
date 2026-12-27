import { act, fireEvent, screen, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { ToastProvider } from '@/components/ui/toast'
import { inAppStatus } from '@/features/launch/inapp'
import type { LaunchFormState } from '@/features/launch/types'
import ru from '../../../messages/ru.json'
import { textOf } from '../p3/text-of'
import { renderWithIntl } from '../render'

// The form of `/go` for a guest (P6-S7, P6-S8): what is asked, what is said, and when there is no form at all.
const start = vi.fn<(slug: string, previous: unknown, form: FormData) => Promise<LaunchFormState>>()
vi.mock('@/features/launch/legal-text', () => ({ readLegalText: async (doc: string) => `text of ${doc}` }))
const browser = vi.hoisted(() => ({ status: null as object | null }))
vi.mock('@/features/launch/use-in-app', () => ({ useInApp: () => browser.status }))
const { GoForm } = await import('@/features/launch/components/go-form')

const { go, profile, inapp } = ru.launch
const CHROME = inAppStatus(
  'Mozilla/5.0 (Linux; Android 16; Pixel 7) AppleWebKit/537.36 Chrome/143.0 Mobile Safari/537.36',
)
const INSTAGRAM = inAppStatus('Mozilla/5.0 (Linux; Android 16; wv) AppleWebKit/537.36 Chrome/143.0 Instagram 400.0')
const HOME_SCREEN = {
  ...inAppStatus('Mozilla/5.0 (iPhone) AppleWebKit/605.1.15 Mobile/15E148'),
  inApp: false,
  blocksGoogle: false,
}

type Props = Parameters<typeof GoForm>[0]
const open = (over: Partial<Props> = {}) =>
  renderWithIntl(
    <ToastProvider>
      <GoForm
        action={start.bind(null, 'binom')}
        slug="binom"
        made="2026-12-28T06:00:00.000Z"
        school="Школа BINOM"
        agent={CHROME}
        error={null}
        {...over}
      >
        <h1>words</h1>
      </GoForm>
    </ToastProvider>,
  )
const at = (id: string) => screen.getByTestId(id) as HTMLInputElement
const type = (id: string, value: string) => fireEvent.change(at(id), { target: { value } })
const fill = () => {
  type('go-first-name', 'Аружан')
  type('go-last-name', 'Сейтқали')
  fireEvent.click(at('go-grade-9'))
  fireEvent.click(at('go-consent'))
}
const send = () => act(async () => fireEvent.click(at('go-google-submit')))
const said = (text: string) => screen.queryAllByText(text)
const notice = () => screen.queryByTestId('go-auth-notice')
const STARTED = 'qadam:google_started_at'

beforeEach(() => {
  sessionStorage.clear()
  vi.clearAllMocks()
  browser.status = CHROME
  start.mockResolvedValue({ values: { first_name: '', last_name: '', grade: '', accept_terms: false }, retry: true })
})
afterEach(() => vi.useRealTimers())

describe('one form, one way in', () => {
  it('names, seven grades, the school, consent and Google; no email, no password, no other submit', () => {
    open()
    expect(screen.getAllByRole('radio').map((r) => (r as HTMLInputElement).value)).toEqual([
      '5',
      '6',
      '7',
      '8',
      '9',
      '10',
      '11',
    ])
    expect(textOf(at('go-form'))).toContain('ШколаШкола BINOM')
    expect(document.querySelectorAll('[type=submit]')).toHaveLength(1)
    expect(document.querySelectorAll('[type=email], [type=password], [autocomplete*=email]')).toHaveLength(0)
    expect(said(go.googleDomain)).toHaveLength(1)
  })

  it('without scripts the browser posts it by itself: real names, real values, an action', () => {
    open()
    const form = at('go-form') as unknown as HTMLFormElement
    expect(form.noValidate).toBe(true)
    fill()
    expect(Object.fromEntries(new FormData(form))).toEqual({
      first_name: 'Аружан',
      last_name: 'Сейтқали',
      grade: '9',
      accept_terms: 'on',
    })
  })

  it('a school without a name is no empty line', () => {
    open({ school: '' })
    expect(said(profile.school)).toHaveLength(0)
    expect(said(profile.notMySchool)).toHaveLength(1)
  })

  it('the rules open over the form, and stay a link for a tab of their own', async () => {
    open()
    const link = screen.getByRole('link', { name: go.terms }) as HTMLAnchorElement
    expect([link.getAttribute('href'), link.target]).toEqual(['/terms', '_blank'])
    await act(async () => fireEvent.click(link))
    expect(textOf(screen.getByTestId('go-legal-sheet'))).toContain('text of terms')
    expect(at('go-consent').checked).toBe(false)
  })
})

describe('what is missing', () => {
  it('nothing filled in: one sentence for the three, one for the consent, and the first field has the focus', async () => {
    open()
    await send()
    expect(start).not.toHaveBeenCalled()
    expect(sessionStorage.getItem(STARTED)).toBeNull()
    expect(said(profile.errRequired)).toHaveLength(1)
    expect(said(profile.errConsent)).toHaveLength(1)
    expect(document.activeElement).toBe(at('go-first-name'))
    expect(at('go-first-name').getAttribute('aria-invalid')).toBe('true')
  })

  it('the sentence goes down to the next field that is missing, and is gone with the last', async () => {
    open()
    await send()
    type('go-first-name', 'Аружан')
    expect(at('go-last-name').getAttribute('aria-invalid')).toBe('true')
    type('go-last-name', 'Сейтқали')
    expect(said(profile.errRequired)).toHaveLength(1)
    await send()
    expect(document.activeElement).toBe(at('go-grade-5'))
    fireEvent.click(at('go-grade-9'))
    expect(said(profile.errRequired)).toHaveLength(0)
    await send()
    expect(document.activeElement).toBe(at('go-consent'))
    fireEvent.click(at('go-consent'))
    expect(said(profile.errConsent)).toHaveLength(0)
  })

  it('what only the server refuses is said in the same place', async () => {
    start.mockResolvedValue({
      values: { first_name: '\u200b', last_name: 'Сейтқали', grade: '9', accept_terms: true },
      error: { key: 'launch.profile.errRequired', field: 'first_name' },
    })
    open()
    fill()
    await send()
    expect(said(profile.errRequired)).toHaveLength(1)
    expect(document.activeElement).toBe(at('go-first-name'))
    expect(said(go.failed)).toHaveLength(0)
  })
})

describe('on the way to Google', () => {
  it('goes once with the campaign and the fields, says so, and remembers when', async () => {
    start.mockReturnValue(new Promise(() => {}))
    open()
    fill()
    await send()
    await send()
    expect(start).toHaveBeenCalledTimes(1)
    const [slug, , form] = start.mock.calls[0]!
    expect(slug).toBe('binom')
    expect(Object.fromEntries(form)).toEqual({
      first_name: 'Аружан',
      last_name: 'Сейтқали',
      grade: '9',
      accept_terms: 'on',
    })
    expect(textOf(at('go-google-submit'))).toBe(go.redirecting)
    expect(Date.now() - Number(sessionStorage.getItem(STARTED))).toBeLessThan(5_000)
  })

  it('ten seconds without an answer get a word', async () => {
    vi.useFakeTimers()
    start.mockReturnValue(new Promise(() => {}))
    open()
    fill()
    await send()
    expect(said(go.slow)).toHaveLength(0)
    act(() => void vi.advanceTimersByTime(10_000))
    expect(said(go.slow)).toHaveLength(1)
  })

  it.each([
    ['no answer', () => start.mockRejectedValue(new TypeError('Failed to fetch'))],
    ['a server that is busy', () => {}],
    [
      'a campaign that has gone meanwhile',
      () =>
        start.mockResolvedValue({
          values: { first_name: '', last_name: '', grade: '', accept_terms: true },
          refusal: { state: 'not_found', values: { slug: 'binom', school: '', max: null, time: null, email: null } },
        }),
    ],
  ])('%s: said in words, the form stays filled in and can be sent again', async (_, given) => {
    given()
    open()
    fill()
    await send()
    expect(said(go.failed)).toHaveLength(1)
    expect(at('go-first-name').value).toBe('Аружан')
    expect(textOf(at('go-google-submit'))).toBe(go.google)
    await send()
    expect(start).toHaveBeenCalledTimes(2)
  })
})

describe('back from Google without a session (docs/04 §3.6)', () => {
  const left = (secondsAgo: number) => sessionStorage.setItem(STARTED, String(Date.now() - secondsAgo * 1000))

  it('refused or cancelled: what to try, and the way to another browser', async () => {
    left(20)
    open({ error: 'google' })
    expect(notice()?.dataset.reason).toBe('google')
    expect(textOf(notice())).toContain(go.googleFailed)
    expect(sessionStorage.getItem(STARTED)).toBeNull() // said once
    fireEvent.click(screen.getByRole('button', { name: inapp.reopen }))
    expect((screen.getByTestId('go-inapp-sheet') as HTMLDialogElement).open).toBe(true)
    expect(at('go-form')).toBeTruthy()
  })

  it('another browser: «Начать заново» leads to the same page without the error, to the first field', () => {
    open({ error: 'other_browser' })
    expect(notice()?.dataset.reason).toBe('other_browser')
    expect(textOf(notice())).toContain(go.otherBrowser)
    const again = screen.getByRole('link', { name: go.restart })
    expect(again.getAttribute('href')).toBe('/go/binom')
    again.addEventListener('click', (event) => event.preventDefault())
    fireEvent.click(again)
    expect(document.activeElement).toBe(at('go-first-name'))
  })

  it.each([
    [1, 'google'],
    [179, 'google'],
    [181, undefined],
  ])('back by itself after %i s: %s', (seconds, reason) => {
    left(seconds)
    open()
    expect(notice()?.dataset.reason).toBe(reason)
  })

  it('a visit that never went there says nothing', () => {
    open()
    expect(notice()).toBeNull()
  })

  it('the browser shows the page as it was left: the form can be sent again, and the hint is there', async () => {
    start.mockReturnValue(new Promise(() => {}))
    open()
    fill()
    await send()
    expect(notice()).toBeNull()
    const event = Object.assign(new Event('pageshow'), { persisted: true })
    act(() => void window.dispatchEvent(event))
    expect(notice()?.dataset.reason).toBe('google')
    expect(textOf(at('go-google-submit'))).toBe(go.google)
    await send()
    expect(start).toHaveBeenCalledTimes(2)
  })

  it('a browser without storage only loses the hint', () => {
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new Error('blocked')
    })
    open()
    expect(notice()).toBeNull()
    expect(at('go-form')).toBeTruthy()
    vi.restoreAllMocks()
  })
})

describe('inside another app Google refuses (docs/04 §3.6)', () => {
  const sheet = () => screen.getByTestId('go-inapp-sheet') as HTMLDialogElement

  it('no form, no Google, no hint about it; the way out is open, and can be opened again', async () => {
    browser.status = INSTAGRAM
    sessionStorage.setItem(STARTED, String(Date.now()))
    open({ agent: INSTAGRAM, error: 'google' })
    expect(screen.queryByTestId('go-form')).toBeNull()
    expect(screen.queryByTestId('go-google-submit')).toBeNull()
    expect(said(go.googleDomain)).toHaveLength(0)
    expect(notice()).toBeNull()
    expect(sheet().open).toBe(true)
    act(() => void sheet().dispatchEvent(new Event('cancel', { cancelable: true }))) // Esc, or a tap beside it
    await waitFor(() => expect(sheet().open).toBe(false))
    fireEvent.click(screen.getByTestId('go-inapp-reopen'))
    expect(sheet().open).toBe(true)
  })

  it('the first page has no form already, and no sheet before the browser has looked at itself', () => {
    browser.status = null // while the page hydrates, and without scripts
    open({ agent: INSTAGRAM })
    expect(screen.queryByTestId('go-form')).toBeNull()
    expect(screen.getByTestId('go-inapp-reopen')).toBeTruthy()
    expect(sheet().open).toBe(false)
  })

  it('an iPhone app on the home screen looks like one to the server and gets its form all the same', () => {
    browser.status = HOME_SCREEN
    open({ agent: { ...HOME_SCREEN, inApp: true, blocksGoogle: true } })
    expect(at('go-form')).toBeTruthy()
    expect(sheet().open).toBe(false)
  })
})
