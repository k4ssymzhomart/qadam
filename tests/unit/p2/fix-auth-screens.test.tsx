import { act, fireEvent, screen, waitFor } from '@testing-library/react'
import { useEffect } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { DeviceOwner } from '@/features/auth/components/device-owner'
import { saveSegment, takeNext } from '@/features/auth/device'
import type { ActionResult } from '@/lib/errors'
import ru from '../../../messages/ru.json'
import { renderWithIntl } from '../render'

// The sign-in screens after a refusal, a repeat and a step back (P2 §9.4 walkthrough).
const push = vi.fn()
const actions = {
  startGoogle: vi.fn(),
  sendEmailCode: vi.fn<(input: unknown) => Promise<ActionResult<{ sentAt: number }>>>(),
  verifyEmailCode: vi.fn<(input: unknown) => Promise<ActionResult>>(),
  signInWithPassword: vi.fn<(input: unknown) => Promise<ActionResult>>(),
  signUpWithPassword: vi.fn<(input: unknown) => Promise<ActionResult<{ maskedEmail: string }>>>(),
  resendConfirmation: vi.fn<(input: unknown) => Promise<ActionResult<{ sentAt: number }>>>(),
  requestPasswordReset: vi.fn<(input: unknown) => Promise<ActionResult>>(),
}
vi.mock('next/navigation', async (original) => ({
  ...(await original<typeof import('next/navigation')>()),
  usePathname: () => '/login',
  useRouter: () => ({ push, back: () => {}, refresh: () => {} }),
}))
vi.mock('@/features/auth/actions', () => actions)
vi.mock('@/features/profile/actions', () => ({ setLocale: vi.fn() }))

const { PortalAuth } = await import('@/features/auth/components/portal-auth')
const { LoginScreen } = await import('@/features/auth/components/login-screen')
const { SignupRole, SignupScreen } = await import('@/features/auth/components/signup-screen')

const sent = { ok: true as const, data: { sentAt: 0 } }
const refused = (code: string, field?: string) => ({
  ok: false as const,
  error: { key: `auth.errors.${code}`, ...(field && { field }) },
})
const at = (id: string) => screen.getByTestId(id) as HTMLInputElement
const type = (id: string, value: string) => fireEvent.change(at(id), { target: { value } })
/** Clicks like a person: the control has the focus first. */
const press = async (id: string) => {
  at(id).focus()
  await act(async () => fireEvent.click(at(id)))
}
const focused = (id: string) => waitFor(() => expect(document.activeElement).toBe(at(id)))

const EMAIL = 'aru@school.kz'

beforeEach(() => {
  localStorage.clear()
  sessionStorage.clear()
  vi.clearAllMocks()
  vi.stubGlobal('scrollTo', () => {})
  actions.sendEmailCode.mockResolvedValue(sent)
  actions.resendConfirmation.mockResolvedValue(sent)
  actions.verifyEmailCode.mockResolvedValue(refused('otp_expired'))
  actions.requestPasswordReset.mockResolvedValue({ ok: true, data: undefined })
  actions.signUpWithPassword.mockResolvedValue({ ok: true, data: { maskedEmail: 'a•••@school.kz' } })
})
afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

describe('/signup without a role', () => {
  it('opens the role it shows as chosen', async () => {
    saveSegment('teacher')
    renderWithIntl(<SignupRole />)
    expect(at('signup-role-teacher').checked).toBe(true)
    expect(at('signup-role-student').checked).toBe(false)
    await press('signup-next')
    expect(push).toHaveBeenLastCalledWith('/signup?role=teacher')
    fireEvent.click(at('signup-role-committee'))
    expect(at('signup-role-committee').checked).toBe(true)
    await press('signup-next')
    expect(push).toHaveBeenLastCalledWith('/signup?role=committee')
  })
  it('starts with a student on a new device', async () => {
    renderWithIntl(<SignupRole />)
    expect(at('signup-role-student').checked).toBe(true)
    await press('signup-next')
    expect(push).toHaveBeenLastCalledWith('/signup?role=student')
  })
})

describe.each([
  ['/', 'portal', () => <PortalAuth />],
  ['/login', 'auth', () => <LoginScreen />],
])('the sign-in panel on %s', (_, id, screenOf) => {
  const mode = id === 'portal' ? 'portal-password-toggle' : 'auth-with-password'

  it('focuses the refused address', async () => {
    actions.sendEmailCode.mockResolvedValue(refused('email_address_invalid', 'email'))
    renderWithIntl(screenOf())
    await press(`${id}-get-code`)
    await focused(`${id}-email`)
    expect(at(`${id}-email`).getAttribute('aria-invalid')).toBe('true')
  })

  it('moves the focus with the password mode, there and back', async () => {
    renderWithIntl(screenOf())
    await press(mode)
    await focused(`${id}-password`)
    await press(`${id}-with-code`)
    await focused(`${id}-email`)
  })

  it('leaves the focus in the address after the typo hint', async () => {
    renderWithIntl(screenOf())
    type(`${id}-email`, 'aru@gmial.com')
    await press('auth-typo')
    expect(at(`${id}-email`).value).toBe('aru@gmail.com')
    await focused(`${id}-email`)
  })

  it('«Изменить почту» keeps the address, and asking again keeps the wait', async () => {
    renderWithIntl(screenOf())
    type(`${id}-email`, EMAIL)
    const start = Date.now()
    vi.spyOn(Date, 'now').mockReturnValue(start)
    await press(`${id}-get-code`)
    await focused('auth-code-field')
    expect(at('auth-resend').textContent).toContain('60')

    vi.mocked(Date.now).mockReturnValue(start + 20_000)
    await press('auth-change-email')
    expect(at(`${id}-email`).value).toBe(EMAIL)
    await focused(`${id}-email`)

    await press(`${id}-get-code`)
    expect(at('auth-resend').textContent).toContain('40')
    await press('auth-change-email')
    type(`${id}-email`, `x${EMAIL}`)
    await press(`${id}-get-code`)
    expect(at('auth-resend').textContent).toContain('60')
    const kept = JSON.stringify([localStorage, sessionStorage])
    expect(kept).toContain('email_code')
    expect(kept).not.toContain('school.kz')
    vi.mocked(Date.now).mockRestore()
  })

  it('a wrong code is announced, and the button brings the focus back to it', async () => {
    renderWithIntl(screenOf())
    type(`${id}-email`, EMAIL)
    await press(`${id}-get-code`)
    await act(async () => type('auth-code-field', '123456')) // the sixth digit submits
    expect((await screen.findByRole('alert')).textContent).toBe('Код не подходит. Проверьте цифры.')
    await press('auth-code-submit')
    await focused('auth-code-field')
  })
})

describe('«Забыли пароль?»', () => {
  it('takes the address along on /login', async () => {
    renderWithIntl(<LoginScreen />)
    type('auth-email', EMAIL)
    await press('auth-with-password')
    await press('auth-forgot')
    expect(at('auth-reset')).toBeTruthy()
    expect(at('auth-email').value).toBe(EMAIL)
  })
  it('takes it from the portal too, once and never through the address bar', async () => {
    const portal = renderWithIntl(<PortalAuth />)
    type('portal-email', EMAIL)
    await press('portal-password-toggle')
    await press('portal-forgot')
    expect(push).toHaveBeenCalledExactlyOnceWith('/login?view=reset')
    portal.unmount()
    const login = renderWithIntl(<LoginScreen reset />)
    expect(at('auth-email').value).toBe(EMAIL)
    login.unmount()
    renderWithIntl(<LoginScreen />)
    expect(at('auth-email').value).toBe('')
  })
})

describe('an account that waits for its confirmation', () => {
  it('«Отправить ещё раз» opens the code step', async () => {
    actions.signInWithPassword.mockResolvedValue(refused('email_not_confirmed'))
    renderWithIntl(<LoginScreen />)
    type('auth-email', EMAIL)
    await press('auth-with-password')
    type('auth-password', 'correct horse')
    await press('auth-sign-in')
    await act(async () => fireEvent.click(screen.getByRole('button', { name: 'Отправить ещё раз' })))
    await focused('auth-code-field')
  })
})

describe('/signup?role=student', () => {
  it('names a password that is too long, at its field', async () => {
    actions.signUpWithPassword.mockResolvedValue(refused('password_too_long', 'password'))
    renderWithIntl(<SignupScreen role="student" showcase={false} />)
    await press('auth-with-password')
    type('auth-email', EMAIL)
    type('auth-password', 'a'.repeat(73))
    await press('auth-create-account')
    await focused('auth-password')
    expect(at('signup-password').textContent).toContain('слишком длинный')
  })
  it('keeps the page that asked for the sign-up, for the end of onboarding', () => {
    renderWithIntl(<SignupScreen role="student" showcase next="/volunteer/1" />)
    expect(takeNext()).toBe('/volunteer/1')
    renderWithIntl(<SignupScreen role="student" showcase />)
    expect(takeNext()).toBe('/home')
  })
  it('comes back from the code to the address', async () => {
    renderWithIntl(<SignupScreen role="student" showcase={false} />)
    await press('auth-get-code')
    type('auth-email', EMAIL)
    await press('auth-get-code')
    await press('auth-change-email')
    expect(at('auth-email').value).toBe(EMAIL)
    await focused('auth-email')
  })
})

// US-PRIV-07: whoever is signed out here may be somebody else
describe.each([
  ['/', () => <PortalAuth />],
  ['/login', () => <LoginScreen next="/volunteer/2" />],
  ['/signup', () => <SignupRole />],
  ['/signup?role=student', () => <SignupScreen role="student" showcase next="/volunteer/2" />],
])('what is on the device when %s opens', (path, screenOf) => {
  const OF_THE_LAST_PERSON = {
    localStorage: [
      'qadam:qr:v1',
      'qadam:coupon:v1:binom',
      'qadam:work:somebody:new',
      'qadam:work:somebody:new:reviewer',
      'qadam:onb:v1',
      'qadam:owner',
      'qadam:activity:v1',
      'qadam:celebrated:first_join',
      'qadam:celebrated:first_certificate',
      'qadam:install:dismissed_at',
    ],
    sessionStorage: ['qadam:auth_method'],
  }
  const OF_THIS_VISIT = {
    localStorage: ['qadam:go:binom', 'qadam:invite:v1', 'qadam-pref:segment'],
    sessionStorage: ['qadam:google_started_at', 'qadam:next', 'qadam:portal:viewed', 'qadam:signup_src'],
  }
  const areas = ['localStorage', 'sessionStorage'] as const
  const SESSION = 'sb-127-auth-token'
  const cookie = (name: string, more = '') => (document.cookie = `${name}=base64-abc; path=/${more}`)
  beforeEach(() => {
    for (const area of areas)
      for (const key of [...OF_THE_LAST_PERSON[area], ...OF_THIS_VISIT[area]]) window[area].setItem(key, 'x')
  })
  afterEach(() => {
    for (const name of [SESSION, `${SESSION}.0`, `${SESSION}-code-verifier`]) cookie(name, '; max-age=0')
  })
  const keys = (area: (typeof areas)[number]) => Object.keys(window[area]).sort()

  it('of the last person goes, of this visit stays', () => {
    cookie(`${SESSION}-code-verifier`) // Google was opened and left again: that is no session
    renderWithIntl(screenOf())
    for (const area of areas) expect(keys(area)).toEqual([...OF_THIS_VISIT[area]].sort())
    // What this page brings itself comes after that
    expect(takeNext()).toBe(path === '/' || path === '/signup' ? '/home' : '/volunteer/2')
  })

  // Signed in through another tab: «Назад» shows this page once more, without asking the server
  it.each([SESSION, `${SESSION}.0`])('stays for somebody who is signed in (%s)', (name) => {
    const before = areas.map(keys)
    cookie(name)
    renderWithIntl(screenOf())
    expect(areas.map(keys)).toEqual(before)
  })
})

it('a page behind a link from a letter reads nothing that somebody else has left', () => {
  localStorage.setItem('qadam:owner', 'aru')
  localStorage.setItem('qadam:onb:v1', 'x')
  const read = vi.fn()
  const Page = () => {
    useEffect(() => read(localStorage.getItem('qadam:onb:v1')), [])
    return null
  }
  renderWithIntl(
    <>
      <DeviceOwner viewerId="dana" />
      <Page />
    </>,
  )
  expect(read).toHaveBeenCalledWith(null)
})

describe('the way back from the code step', () => {
  it('the form for an expired link has the focus in the address again', async () => {
    renderWithIntl(<LoginScreen errorCode="confirm_link" />)
    type('auth-email', EMAIL)
    await press('auth-send-new')
    await press('auth-change-email')
    expect(at('auth-email').value).toBe(EMAIL)
    await focused('auth-email')
  })
  it('hands the password typed last over with the code', async () => {
    renderWithIntl(<SignupScreen role="student" showcase={false} />)
    await press('auth-with-password')
    type('auth-email', EMAIL)
    type('auth-password', 'first password')
    await press('auth-create-account')
    await act(async () => fireEvent.click(screen.getAllByRole('button', { name: ru.ui.back })[0]!))
    type('auth-password', 'second password')
    await press('auth-create-account')
    await press('auth-enter-code')
    type('auth-code-field', '123456')
    await waitFor(() => expect(actions.verifyEmailCode).toHaveBeenCalled())
    expect(actions.verifyEmailCode).toHaveBeenLastCalledWith(
      expect.objectContaining({ email: EMAIL, token: '123456', password: 'second password' }),
    )
  })
  it.each([
    [EMAIL, 'chosen password'],
    ['dana@school.kz', undefined],
  ])('a sign-in code for %s takes along %s', async (address, password) => {
    renderWithIntl(<SignupScreen role="student" showcase={false} />)
    const back = () => act(async () => fireEvent.click(screen.getAllByRole('button', { name: ru.ui.back })[0]!))
    await press('auth-with-password')
    type('auth-email', EMAIL)
    type('auth-password', 'chosen password')
    await press('auth-create-account')
    await back()
    await back()
    await press('auth-get-code')
    type('auth-email', address)
    await press('auth-get-code')
    type('auth-code-field', '123456')
    await waitFor(() => expect(actions.verifyEmailCode).toHaveBeenCalled())
    expect(actions.verifyEmailCode).toHaveBeenLastCalledWith(expect.objectContaining({ email: address, password }))
  })
})

describe('a form sent before the page has hydrated', () => {
  it.each([
    ['/', () => <PortalAuth />],
    ['/login', () => <LoginScreen />],
  ])('%s never puts what was typed into the URL', (_, screenOf) => {
    renderWithIntl(screenOf())
    const forms = [...document.querySelectorAll('form')]
    expect(forms.length).toBeGreaterThan(0)
    for (const form of forms) expect(form.method).toBe('post')
  })
  it('/signup opens the page of the chosen role, as the button does later', () => {
    renderWithIntl(<SignupRole />)
    const form = document.querySelector('form')!
    fireEvent.click(screen.getByTestId('signup-role-teacher'))
    expect(form.method).toBe('get')
    expect([...new FormData(form)]).toEqual([['role', 'teacher']])
  })
  it('/signup goes on with the role that the page shows, also when React has not heard the tap', () => {
    renderWithIntl(<SignupRole />)
    screen.getByTestId<HTMLInputElement>('signup-role-committee').checked = true
    fireEvent.submit(document.querySelector('form')!)
    expect(push).toHaveBeenLastCalledWith('/signup?role=committee')
  })
})
