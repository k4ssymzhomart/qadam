import { act, fireEvent, screen } from '@testing-library/react'
import { createTranslator } from 'next-intl'
import type { ComponentProps, ReactElement, ReactNode } from 'react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { CouponCard } from '@/components/launch/coupon-card'
import type { ClaimNow } from '@/features/launch/components/claim-now'
import { parseSavedCoupon, readSavedCoupon } from '@/features/launch/saved-coupon'
import type { SavedCoupon } from '@/features/launch/types'
import ru from '../../../messages/ru.json'
import { student } from '../export/people'
import { textOf } from '../p3/text-of'
import { renderWithIntl } from '../render'

// /me/coupon (P6-S9, P6-S10): which of its faces it shows, and the copy on the phone when it cannot be read.
const fake = vi.hoisted(() => ({ page: vi.fn(), search: '', report: vi.fn() }))
vi.mock('next-intl/server', () => ({
  getTranslations: async (namespace: never) => createTranslator({ locale: 'ru', messages: ru, namespace }),
  getLocale: async () => 'ru',
}))
vi.mock('next/navigation', async (original) => ({
  ...(await original<object>()),
  redirect: (to: string) => {
    throw new Error(`REDIRECT ${to}`)
  },
  useSearchParams: () => new URLSearchParams(fake.search),
}))
vi.mock('@/lib/auth/viewer', () => ({ requireViewer: async () => student }))
vi.mock('@/features/launch/queries', () => ({ getCouponPage: fake.page }))
vi.mock('@/features/auth/actions', () => ({ signOut: vi.fn() }))
vi.mock('@/features/telegram/components/coupon-telegram', () => ({
  CouponTelegram: ({ slug }: { slug: string }) => <p data-testid="telegram">{slug}</p>,
}))
vi.mock('@/features/analytics/use-error-report', () => ({ useErrorReport: fake.report }))
vi.mock('@/components/launch/coupon-card', () => ({
  CouponCard: ({ data, action }: ComponentProps<typeof CouponCard>) => (
    <section data-testid="card" data-id={data.coupon.id}>
      {action}
    </section>
  ),
}))
vi.mock('@/features/launch/components/claim-now', () => ({
  ClaimNow: ({ slug, opensAt, values, account }: ComponentProps<typeof ClaimNow>) => (
    <section data-testid="claim" data-slug={slug} data-opens={opensAt} data-time={values.time}>
      {account as ReactNode}
    </section>
  ),
}))
const { default: MyCouponPage, generateMetadata } = await import('@/app/(app)/me/coupon/page')
const { default: CouponError } = await import('@/app/(app)/me/coupon/error')

const campaign = { slug: 'binom', window: { registration_starts_at: '2026-12-28T05:55:00.000Z' } }
const values = { slug: 'binom', school: 'BINOM', max: 300, time: '10:55', email: null }
const given = (over: object | null) =>
  fake.page.mockResolvedValue(
    over && { serverNow: '2026-12-28T05:00:00Z', state: 'active', values, campaign, coupon: null, ...over },
  )
const open = async (search: Record<string, string | string[]> = {}) =>
  renderWithIntl(
    (await MyCouponPage({ params: Promise.resolve({}), searchParams: Promise.resolve(search) })) as ReactElement,
  )

beforeEach(() => {
  vi.clearAllMocks()
  localStorage.clear()
  fake.search = ''
})

describe('which face /me/coupon shows', () => {
  it('has a title without a name or a code', async () => {
    expect(await generateMetadata()).toEqual({ title: 'Мой купон · Qadam' })
  })

  it('the coupon, with a place for Telegram under it', async () => {
    given({ coupon: { id: 'coupon-1' } })
    await open({ c: 'binom' })
    expect(fake.page).toHaveBeenCalledWith(student, 'binom', 'ru')
    expect(screen.getByTestId('card').dataset.id).toBe('coupon-1')
    expect(screen.getByTestId('telegram').textContent).toBe('binom')
  })

  it('without a campaign in the address the query looks for the newest; without any the start page is the place', async () => {
    given(null)
    await expect(open()).rejects.toThrow('REDIRECT /home')
    expect(fake.page).toHaveBeenCalledWith(student, null, 'ru')
    await expect(open({ c: ['first', 'second'] })).rejects.toThrow('REDIRECT /home')
    expect(fake.page).toHaveBeenLastCalledWith(student, 'first', 'ru')
  })

  it.each(['issuing', 'not_started'])(
    '%s: the form asks for the coupon, and says whose account it is',
    async (state) => {
      given({ state })
      await open({ c: 'binom' })
      expect(screen.getByTestId('claim').dataset).toMatchObject({ slug: 'binom', opens: '2026-12-28T05:55:00.000Z' })
      expect(textOf(screen.getByTestId('coupon-sign-out'))).toContain('Аружан С.')
    },
  )

  it.each([
    ['ended', 'Акция завершена'],
    ['out_of_stock', 'Купоны закончились'],
    ['paused', 'Выдача на паузе'],
    ['issuing_ended', ru.launch.go.endedTitle],
    ['not_found', ru.launch.go.notFoundTitle],
  ])('%s is said in words, and nothing is asked for', async (state, title) => {
    given({ state, campaign: state === 'not_found' ? null : campaign })
    await open({ c: 'binom' })
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe(title)
    expect(screen.queryByTestId('claim')).toBeNull()
  })
})

const copy = (over: Partial<SavedCoupon> = {}): SavedCoupon => ({
  token: 'AbCdEfGhIjKlMnOpQrSt_-',
  short_code: 'K7MP-42QX',
  prize_label: 'Выпечка + сок',
  redeem_location: 'Буфет, 1 этаж',
  redeem_ends_at: '2099-12-28T10:30:00.000Z',
  holder: { first_name: 'Аружан', grade: 9 },
  status: 'active',
  qr_svg: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 41 41"></svg>',
  saved_at: '2026-12-28T06:00:00.000Z',
  ...over,
})
const save = (slug: string, value: unknown) =>
  localStorage.setItem(`qadam:coupon:v1:${slug}`, typeof value === 'string' ? value : JSON.stringify(value))

describe('the copy on the phone', () => {
  it.each([
    ['nothing', null],
    ['no JSON', '{'],
    ['a coupon that is used', JSON.stringify(copy({ status: 'redeemed', qr_svg: '' }))],
    ['a code that is no picture of ours', JSON.stringify(copy({ qr_svg: '<img src=x>' }))],
    ['a copy without a holder', JSON.stringify({ ...copy(), holder: null })],
    ['a list', '[]'],
  ])('%s is no copy', (_, raw) => {
    expect(parseSavedCoupon(raw)).toBeNull()
  })

  it('is the one of the campaign, or the one that was saved last', () => {
    save('binom', copy({ short_code: 'AAAA-2222' }))
    save('fair', copy({ short_code: 'BBBB-3333', saved_at: '2026-12-28T06:05:00.000Z' }))
    save('used', copy({ status: 'redeemed', qr_svg: '', saved_at: '2026-12-28T07:00:00.000Z' }))
    const codeOf = (slug: string | null) => parseSavedCoupon(readSavedCoupon(slug))?.short_code
    expect([codeOf('binom'), codeOf('fair'), codeOf(null)]).toEqual(['AAAA-2222', 'BBBB-3333', 'BBBB-3333'])
    expect([codeOf('used'), codeOf('other')]).toEqual([undefined, undefined])
  })

  it('is no reason to break where storage is blocked', () => {
    const blocked = vi.spyOn(window, 'localStorage', 'get').mockImplementation(() => {
      throw new DOMException('blocked', 'SecurityError')
    })
    expect(readSavedCoupon(null)).toBeNull()
    blocked.mockRestore()
  })
})

describe('when the coupon cannot be read', () => {
  const failure = new Error('launch.coupon: 57014')
  const show = () => {
    const retry = vi.fn()
    renderWithIntl(<CouponError error={failure} retry={retry} />)
    return retry
  }

  it('the saved one is shown, says that it is saved, and can be asked for again', async () => {
    save('binom', copy())
    fake.search = 'c=binom'
    const retry = show()
    const words = textOf(screen.getByTestId('coupon-saved'))
    for (const word of ['Купон в буфет', 'Выпечка + сок', 'Код K7MP-42QX', 'Аружан · 9 класс'])
      expect(words).toContain(word)
    expect(words).toContain('Действует до 28.12, 15:30 · Буфет, 1 этаж')
    expect(screen.getByTestId('coupon-offline-banner').textContent).toBe('Нет интернета — показан сохранённый купон')
    expect(screen.getByRole('img', { name: 'QR-код купона' })).toBeTruthy()
    await act(async () => fireEvent.click(screen.getByRole('button', { name: 'Повторить' })))
    expect(retry).toHaveBeenCalledTimes(1)
    expect(fake.report).toHaveBeenCalledWith(failure)
  })

  it('without a copy, or with one of another campaign, it says that something failed', () => {
    save('fair', copy())
    fake.search = 'c=binom'
    show()
    expect(screen.queryByTestId('coupon-saved')).toBeNull()
    expect(textOf(screen.getByTestId('coupon-error'))).toContain(ru.errors.serverTitle)
    expect(screen.getByRole('button', { name: 'Повторить' })).toBeTruthy()
  })
})
