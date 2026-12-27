import { act, fireEvent, screen } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { LaunchFormState } from '@/features/launch/types'
import ru from '../../../messages/ru.json'
import { textOf } from '../p3/text-of'
import { renderWithIntl } from '../render'

// «Последний шаг» (P6-S7, docs/04 §4.4): signed in with Google, and the form has not come along.
const complete = vi.fn<(slug: string, previous: unknown, form: FormData) => Promise<LaunchFormState>>()
vi.mock('@/features/launch/legal-text', () => ({ readLegalText: async () => null }))
vi.mock('@/features/auth/actions', () => ({ signOut: vi.fn() }))
vi.mock('@/features/profile/actions', () => ({ setLocale: vi.fn() }))
vi.mock('next/navigation', async (original) => ({
  ...(await original<object>()),
  useRouter: () => ({ refresh: () => {} }),
}))
const { LastStep } = await import('@/features/launch/components/last-step')

const { go, profile, coupon } = ru.launch
const EMPTY = { first_name: '', last_name: '', grade: '', accept_terms: false }
const open = () =>
  renderWithIntl(
    <LastStep
      action={complete.bind(null, 'binom')}
      slug="binom"
      made="2026-12-28T06:00:00.000Z"
      school="Школа BINOM"
      firstName="Дана"
      lastName="Ахметова"
      account="Дана"
      ribbon={<p>ribbon</p>}
    />,
  )
const at = (id: string) => screen.getByTestId(id) as HTMLInputElement
const send = () => act(async () => fireEvent.click(at('go-last-step-submit')))
const fill = () => {
  fireEvent.click(at('go-grade-8'))
  fireEvent.click(at('go-consent'))
}

beforeEach(() => {
  vi.clearAllMocks()
  vi.stubGlobal('scrollTo', vi.fn())
  complete.mockResolvedValue({ values: EMPTY, retry: true })
})

describe('«Последний шаг»', () => {
  it('has the names of the account, and says whose account it is and that it is a test', () => {
    open()
    expect([at('go-first-name').value, at('go-last-name').value]).toEqual(['Дана', 'Ахметова'])
    expect(textOf(screen.getByTestId('coupon-sign-out'))).toBe(go.signedInAs.replace('{name}', 'Дана'))
    expect(screen.getByText('ribbon')).toBeTruthy()
    expect(document.querySelectorAll('[type=submit]')).toHaveLength(1)
    expect(document.querySelectorAll('[type=email], [type=password]')).toHaveLength(0)
  })

  it('a teacher goes on where teachers sign up', () => {
    open()
    expect(screen.getByRole('link', { name: profile.teacher }).getAttribute('href')).toBe('/onboarding?role=teacher')
  })

  it('asks for what is missing before it goes', async () => {
    open()
    await send()
    expect(complete).not.toHaveBeenCalled()
    expect(screen.getByText(profile.errRequired)).toBeTruthy()
    expect(document.activeElement).toBe(at('go-grade-5'))
    fill()
    await send()
    expect(complete).toHaveBeenCalledTimes(1)
    const [slug, , form] = complete.mock.calls[0]!
    expect([slug, Object.fromEntries(form)]).toEqual([
      'binom',
      { first_name: 'Дана', last_name: 'Ахметова', grade: '8', accept_terms: 'on' },
    ])
  })

  it('no answer: said in words, the form stays filled in', async () => {
    complete.mockRejectedValue(new TypeError('Failed to fetch'))
    open()
    fill()
    await send()
    expect(screen.getByText(go.failed)).toBeTruthy()
    expect(at('go-first-name').value).toBe('Дана')
    expect(at('go-grade-8').checked).toBe(true)
  })

  it('a refusal takes the place of the form and is read from its beginning', async () => {
    complete.mockResolvedValue({
      values: EMPTY,
      refusal: { state: 'out_of_stock', values: { slug: 'binom', school: 'BINOM', max: 300, time: null, email: null } },
    })
    open()
    fill()
    await send()
    expect(screen.queryByTestId('go-last-step')).toBeNull()
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe(go.outOfStockTitle)
    expect(document.activeElement?.contains(screen.getByTestId('coupon-state'))).toBe(true)
    expect(window.scrollTo).toHaveBeenCalledWith(0, 0)
    expect(screen.getByTestId('coupon-sign-out')).toBeTruthy()
    expect(textOf(screen.getByTestId('coupon-state'))).toContain(coupon.usedCta)
  })
})
