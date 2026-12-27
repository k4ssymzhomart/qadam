import { act, fireEvent, screen } from '@testing-library/react'
import { readFileSync } from 'node:fs'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { SavedCoupon } from '@/features/launch/types'
import en from '../../../messages/en.json'
import kk from '../../../messages/kk.json'
import ru from '../../../messages/ru.json'

// The coupon on the page of the service worker (P6-S10): `CouponCard` writes the copy, this static file reads it with a
// script of its own. The participant's QR on the same page: tests/unit/p3/my-qr.test.tsx.
const html = readFileSync('public/offline.html', 'utf8')
const SVG = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 41 41"></svg>'

/** Returns the `reload` of this visit: the listeners of the visits before it stay on the window. */
function visit(address: string, locale = 'ru') {
  const reload = vi.fn()
  document.cookie = `NEXT_LOCALE=${locale}; path=/`
  document.body.innerHTML = html.slice(html.indexOf('<main>'), html.indexOf('</main>') + 7)
  const { pathname, search } = new URL(address, 'https://qadam.test')
  const script = html.slice(html.indexOf('<script>') + 8, html.indexOf('</script>'))
  new Function('location', script)({ pathname, search, reload })
  return reload
}
function save(slug: string, over: Partial<SavedCoupon> = {}) {
  const copy: SavedCoupon = {
    token: 'AbCdEfGhIjKlMnOpQrSt_-',
    short_code: 'K7MP-42QX',
    prize_label: '1 позиция: выпечка + сок',
    redeem_location: 'Буфет, 1 этаж',
    redeem_ends_at: '2026-12-28T10:30:00.000Z',
    holder: { first_name: 'Аружан', grade: 9 },
    status: 'active',
    qr_svg: SVG,
    saved_at: '2026-12-28T06:04:31.000Z',
    ...over,
  }
  localStorage.setItem(`qadam:coupon:v1:${slug}`, JSON.stringify(copy))
}
const cards = () => screen.queryAllByTestId('offline-card')
const lines = (card = cards()[0]!) => [...card.children].map((line) => line.textContent)
const buttons = () => screen.queryAllByTestId('offline-show-coupon')

beforeEach(() => {
  vi.useFakeTimers({ now: Date.parse('2026-12-28T06:10:00.000Z') })
  localStorage.clear()
  document.documentElement.className = ''
})
afterEach(() => {
  vi.useRealTimers()
  document.cookie = 'NEXT_LOCALE=; path=/; max-age=0'
  document.body.innerHTML = ''
})

describe('/me/coupon without a network', () => {
  it.each([
    ['ru', ru, 'Аружан · 9 класс', 'Действует до 15:30 · Буфет, 1 этаж'],
    ['kk', kk, 'Аружан · 9-сынып', 'Соңғы мерзім: 15:30 · Буфет, 1 этаж'],
    ['en', en, 'Аружан · Grade 9', 'Valid until 15:30 · Буфет, 1 этаж'],
  ])(
    'the saved coupon is there at once, in the words of the card (%s)',
    (locale, { launch: { coupon } }, holder, until) => {
      save('binom')
      visit('/me/coupon?c=binom', locale)
      expect(cards()).toHaveLength(1)
      expect(cards()[0]!.hidden).toBe(false)
      expect(lines()).toEqual([
        coupon.title,
        '1 позиция: выпечка + сок',
        '',
        'K7MP-42QX',
        holder,
        until,
        coupon.offline,
      ])
      expect(screen.getByText('K7MP-42QX').dataset.label).toBe(coupon.codeLabel)
      expect(screen.getByTestId('coupon-offline-banner').textContent).toBe(coupon.offline)
      expect(cards()[0]!.querySelector('img')!.src).toMatch(/^data:image\/svg\+xml/)
      expect(document.documentElement.classList.contains('show-qr')).toBe(true) // the cloud gives way to the code
    },
  )

  it('without a campaign in the address: the coupon that is good, though another was saved later', () => {
    save('used', { status: 'redeemed', qr_svg: '', saved_at: '2026-12-28T06:09:00.000Z' })
    save('old', { short_code: 'AAAA-2222', saved_at: '2026-12-20T06:00:00.000Z' })
    save('new', { short_code: 'BBBB-3333' })
    visit('/me/coupon')
    expect(cards().map(({ hidden }) => hidden)).toEqual([false, true])
    expect(lines()).toContain('BBBB-3333')
    expect(lines(cards()[1])).toContain('AAAA-2222')
  })

  it('another campaign than the saved one is not passed off as it', () => {
    save('binom')
    visit('/me/coupon?c=other')
    expect(cards()[0]!.hidden).toBe(true)
    expect(buttons()).toHaveLength(1)
  })

  it.each([
    ['redeemed', [ru.launch.coupon.usedTitle, '1 позиция: выпечка + сок']],
    ['void', [ru.launch.coupon.voidTitle, '1 позиция: выпечка + сок', ru.launch.coupon.voidBody]],
  ] as const)('a %s coupon says so and shows no code, even if one was left', (status, said) => {
    save('binom', { status })
    visit('/me/coupon?c=binom')
    expect(lines()).toEqual(said)
    expect(cards()[0]!.querySelector('img')).toBeNull()
    expect(buttons()).toHaveLength(0)
  })

  it('an end on another day comes with its date, a missing one with nothing', () => {
    save('binom', { redeem_ends_at: '2026-12-29T19:30:00.000Z' }) // half past midnight in Almaty
    visit('/me/coupon')
    expect(lines()).toContain('Действует до 30.12, 00:30 · Буфет, 1 этаж')
    save('binom', { redeem_ends_at: null })
    visit('/me/coupon')
    expect(lines()).toContain('Буфет, 1 этаж')
    save('binom', { redeem_ends_at: null, redeem_location: '' })
    visit('/me/coupon')
    expect(lines().join()).not.toMatch(/Действует|·\s*(,|$)/)
  })
})

describe('any other page without a network', () => {
  it('waits for the button', () => {
    save('binom')
    visit('/volunteer')
    expect(cards()[0]!.hidden).toBe(true)
    const [button] = buttons()
    expect([button!.textContent, button!.getAttribute('aria-expanded')]).toEqual(['Показать купон', 'false'])
    fireEvent.click(button!)
    expect([cards()[0]!.hidden, button!.getAttribute('aria-expanded')]).toEqual([false, 'true'])
    expect(lines()).toContain('Нет интернета — показан сохранённый купон')
  })

  it('two good coupons are told apart by what they are for', () => {
    save('binom')
    save('tea', { prize_label: 'Чай', saved_at: '2026-12-28T07:00:00.000Z' })
    visit('/')
    expect(buttons().map((button) => button.textContent)).toEqual([
      'Показать купон · Чай',
      'Показать купон · 1 позиция: выпечка + сок',
    ])
  })

  it('a coupon that is used or void has nothing to show, and neither has a copy that is broken', () => {
    save('used', { status: 'redeemed', qr_svg: '' })
    save('void', { status: 'void', qr_svg: '' })
    localStorage.setItem('qadam:coupon:v1:broken', '{')
    visit('/')
    expect(cards()).toHaveLength(0)
    expect(document.getElementById('saved')!.hidden).toBe(true)
  })

  it('what is stored is text and never markup', () => {
    save('binom', { short_code: '<img src=x onerror=alert(1)>', qr_svg: '<img src=x>' })
    visit('/me/coupon')
    expect(cards()[0]!.querySelector('img')).toBeNull()
    expect(lines()).toContain('<img src=x onerror=alert(1)>')
  })
})

describe('«Страница обновится, когда сеть вернётся.»', () => {
  const pass = (ms: number) => act(() => vi.advanceTimersByTime(ms))
  it('it does, a moment later', () => {
    const reload = visit('/me/coupon')
    window.dispatchEvent(new Event('online'))
    pass(1_900)
    expect(reload).not.toHaveBeenCalled()
    pass(100)
    expect(reload).toHaveBeenCalledTimes(1)
  })

  it('not for a network that is gone again, and not over a reload that has begun', () => {
    const reload = visit('/me/coupon')
    for (const gone of ['offline', 'beforeunload']) {
      window.dispatchEvent(new Event('online'))
      pass(500)
      window.dispatchEvent(new Event(gone))
      pass(5_000)
    }
    expect(reload).not.toHaveBeenCalled()
  })
})
