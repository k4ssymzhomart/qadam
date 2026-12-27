import { act, screen } from '@testing-library/react'
import { NextIntlClientProvider } from 'next-intl'
import { renderToString } from 'react-dom/server'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { RecentChecks, RememberCheck } from '@/features/certificates/components/recent-checks'
import {
  checkOf,
  parseChecks,
  rememberCheck,
  savedChecks,
  type RecentCheck,
} from '@/features/certificates/recent-checks'
import kk from '../../../messages/kk.json'
import ru from '../../../messages/ru.json'
import { textOf } from '../p3/text-of'
import { inIntl, renderWithIntl } from '../render'
import { at, broken, CODE, limited, revoked, unknown, valid } from './views'

// «Последние проверки» of a committee (P7-S2): ten, on this device only.
const KEY = 'qadam:verify:recent'
const checkedAt = at('14:05')
/** n = 1…32 → another code each time */
const code = (n: number) => `QDM-0000-000${'0123456789ABCDEFGHJKMNPQRSTVWXYZ'[n]}`
const check = (n: number, more: Partial<RecentCheck> = {}): RecentCheck => ({
  code: code(n),
  status: 'valid',
  checkedAt,
  at: n * 1000,
  ...more,
})
const saved = () => parseChecks(savedChecks())

beforeEach(() => localStorage.clear())
afterEach(() => vi.restoreAllMocks())

describe('what is kept of a check', () => {
  it('the code, the answer and the time: no title, no name, no school', () => {
    expect(checkOf(CODE, valid, 5)).toEqual({ code: CODE, status: 'valid', checkedAt: valid.checkedAt, at: 5 })
    expect(checkOf(CODE, revoked, 5)?.status).toBe('revoked')
    expect(checkOf(CODE, unknown, 5)?.status).toBe('not_found')
    rememberCheck(checkOf(CODE, valid, 5)!)
    expect(localStorage.getItem(KEY)).not.toMatch(/Аружан|двор|BINOM|Нурланова/)
    expect(localStorage).toHaveLength(1)
  })

  it('nothing, when there was no answer', () => {
    expect([checkOf(CODE, limited, 5), checkOf(CODE, broken, 5)]).toEqual([null, null])
  })

  it('the last ten, the newest first', () => {
    for (let n = 1; n <= 12; n++) rememberCheck(check(n))
    expect(saved().map((one) => one.code)).toEqual([12, 11, 10, 9, 8, 7, 6, 5, 4, 3].map(code))
  })

  it('one line per code, with its last answer', () => {
    rememberCheck(check(1))
    rememberCheck(check(2))
    rememberCheck(check(1, { at: 9000, status: 'revoked' }))
    expect(saved().map((one) => [one.code, one.status])).toEqual([
      [code(1), 'revoked'],
      [code(2), 'valid'],
    ])
  })

  it('a page shown again by «назад» does not become the last check', () => {
    rememberCheck(check(1, { status: 'revoked', at: 9000 }))
    rememberCheck(check(2, { at: 9500 }))
    rememberCheck(check(1, { at: 1000 }))
    expect(saved().map((one) => [one.code, one.status])).toEqual([
      [code(2), 'valid'],
      [code(1), 'revoked'],
    ])
  })
})

describe('what somebody else has written there', () => {
  it.each(['', 'null', '{}', '"QDM"', '[', '[1, null, "x"]'])('%s is an empty list', (text) => {
    localStorage.setItem(KEY, text)
    expect(saved()).toEqual([])
    rememberCheck(check(1))
    expect(saved()).toEqual([check(1)])
  })

  it('a line that is no check is left out', () => {
    const wrong = [
      { ...check(2), code: '/admin' },
      { ...check(2), code: 'qdm00000002' }, // not as we write it
      { ...check(2), status: 'constructor' },
      { ...check(2), checkedAt: null },
      { ...check(2), checkedAt: { date: '27 дек. 2026 г.', time: '14:05' } }, // one language only
      { ...check(2), checkedAt: { date: checkedAt.date } },
      { ...check(2), at: '5' },
    ]
    localStorage.setItem(KEY, JSON.stringify([...wrong, check(3)]))
    expect(saved()).toEqual([check(3)])
  })

  it('a browser without storage loses the list and nothing else', () => {
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new Error('blocked')
    })
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('blocked')
    })
    expect(() => rememberCheck(check(1))).not.toThrow()
    renderWithIntl(<RecentChecks />)
    expect(screen.getByText(ru.verify.recentEmpty)).toBeTruthy()
  })
})

describe('RecentChecks', () => {
  const rows = () => screen.getAllByRole('link').map((row) => [row.getAttribute('href'), textOf(row)])

  it('each one leads to its page once more, and says what it was', () => {
    rememberCheck(check(1))
    rememberCheck(check(2, { status: 'revoked' }))
    rememberCheck(check(3, { status: 'not_found' }))
    renderWithIntl(<RecentChecks />)
    expect(screen.getByTestId('verify-recent').textContent).toContain(ru.verify.recentNote)
    const when = '27 дек. 2026 г., 14:05'
    expect(rows()).toEqual([
      [`/verify/${code(3)}`, `${code(3)}${when}${ru.verify.unknown}`],
      [`/verify/${code(2)}`, `${code(2)}${when}${ru.certificates.status.revoked}`],
      [`/verify/${code(1)}`, `${code(1)}${when}${ru.certificates.status.issued}`],
    ])
    expect(screen.queryByText(ru.verify.recentEmpty)).toBeNull()
  })

  it('after a change of the language the days of the old checks follow', () => {
    rememberCheck(check(1))
    renderWithIntl(
      <NextIntlClientProvider locale="kk" messages={kk}>
        <RecentChecks />
      </NextIntlClientProvider>,
    )
    expect(rows()).toEqual([[`/verify/${code(1)}`, `${code(1)}2026 ж. 27 жел., 14:05${kk.certificates.status.issued}`]])
  })

  it('without one it says so, and on the server it says neither', () => {
    renderWithIntl(<RecentChecks />)
    expect(screen.getByText(ru.verify.recentEmpty)).toBeTruthy()
    const html = renderToString(inIntl(<RecentChecks />))
    expect(html).toContain(ru.verify.recent)
    expect(html).not.toContain(ru.verify.recentEmpty)
  })

  it('a check in another tab appears', () => {
    renderWithIntl(<RecentChecks />)
    rememberCheck(check(1))
    act(() => void window.dispatchEvent(new StorageEvent('storage', { key: KEY })))
    expect(rows()).toHaveLength(1)
  })

  it('RememberCheck draws nothing and writes once', () => {
    const { container, rerender } = renderWithIntl(<RememberCheck check={check(1)} />)
    expect(container.innerHTML).toBe('')
    expect(saved()).toEqual([check(1)])
    rerender(inIntl(<RememberCheck check={check(2)} />))
    expect(saved()).toHaveLength(2)
  })
})
