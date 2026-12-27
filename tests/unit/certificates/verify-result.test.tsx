import { render, screen } from '@testing-library/react'
import { NextIntlClientProvider } from 'next-intl'
import { describe, expect, expectTypeOf, it } from 'vitest'
import { VERIFY_ART, VerifyResult } from '@/components/certificates/verify-result'
import type { VerifyView } from '@/features/certificates/staff-types'
import en from '../../../messages/en.json'
import kk from '../../../messages/kk.json'
import ru from '../../../messages/ru.json'
import { textOf } from '../p3/text-of'
import { renderWithIntl } from '../render'
import { broken, CODE, limited, revoked, unknown, valid } from './views'

// What the check of a certificate says (P7-S2, docs/02 §7.16) [F4.3], to a stranger and to the committee alike.
const t = ru.verify
const result = () => screen.getByTestId('verify-result')

describe('VerifyResult', () => {
  it('has no field for a surname, a mark, an e-mail or a phone', () => {
    expectTypeOf<keyof Extract<VerifyView, { status: 'valid' }>>().toEqualTypeOf<
      | 'status'
      | 'code'
      | 'kind'
      | 'title'
      | 'holder'
      | 'hoursLabel'
      | 'issuedOn'
      | 'school'
      | 'signatory'
      | 'partners'
      | 'checkedAt'
    >()
    expectTypeOf<keyof Extract<VerifyView, { status: 'revoked' }>>().toEqualTypeOf<
      'status' | 'code' | 'revokedOn' | 'byOwner' | 'checkedAt'
    >()
  })

  it('valid: the answer first, then what was confirmed, by whom and when it was checked', () => {
    renderWithIntl(<VerifyResult view={valid} />)
    expect(result().dataset.status).toBe('valid')
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe(t.valid)
    expect(result().textContent!.startsWith(t.valid)).toBe(true)
    expect(result().textContent).toContain(ru.certificates.sheetTitle.volunteer_hours)
    expect(result().textContent).toContain('Чистый двор')
    expect(
      screen
        .getAllByRole('listitem')
        .map(textOf)
        .filter((row) => row !== 'BI Group'),
    ).toEqual([
      'КомуАружан С.',
      'Часы2,5',
      'Дата19 декабря 2026 г.',
      'ВыдалаШкола BINOM',
      'ПодтверждениеНурланова Айгуль Сериковна, завуч',
      'ПартнёрыBI Group',
      `Код${CODE}`,
    ])
    expect(textOf(result())).toContain('Проверено 27 дек. 2026 г., 01:30 (Астана)')
  })

  it('valid without hours, a signatory and partners: these lines are left out, not empty', () => {
    renderWithIntl(<VerifyResult view={{ ...valid, hoursLabel: null, signatory: null, partners: [] }} />)
    expect(screen.getAllByRole('listitem')).toHaveLength(4)
    expect(result().textContent).not.toMatch(/Часы|Подтверждение|Партнёры|null/)
  })

  it.each([
    [false, false],
    [true, true],
  ])('revoked, by the owner %s: the day and the code, and nothing of the person or the content', (byOwner, said) => {
    renderWithIntl(<VerifyResult view={{ ...revoked, byOwner } as VerifyView} />)
    expect(result().dataset.status).toBe('revoked')
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe(t.revoked)
    expect(textOf(result())).toContain('Отозван 20 декабря 2026 г.')
    expect(result().textContent!.includes(t.revokedOwner)).toBe(said)
    expect(screen.getAllByRole('listitem').map(textOf)).toEqual([`Код${CODE}`])
    expect(textOf(result())).toContain('Проверено 27 дек. 2026 г., 01:30 (Астана)')
  })

  it.each([
    ['not_found', unknown, t.notFoundTitle],
    ['rate_limited', limited, t.rateLimited],
    ['error', broken, ru.errors.load],
  ] as const)('%s: one sentence, and below it what can be done', (status, view, words) => {
    renderWithIntl(
      <VerifyResult view={view}>
        <button>next</button>
      </VerifyResult>,
    )
    expect(result().dataset.status).toBe(status)
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe(words)
    expect(result().textContent).toBe(`${words}next`)
    expect(result().lastElementChild!.textContent).toBe('next')
  })

  it('under the title of a sheet it is a heading of level 3', () => {
    renderWithIntl(<VerifyResult view={valid} headingLevel="h3" />)
    expect(screen.queryByRole('heading', { level: 1 })).toBeNull()
    expect(screen.getByRole('heading', { level: 3 }).textContent).toBe(t.valid)
  })

  it('a long title is set smaller, so that the name stays on the first screen of a phone', () => {
    const size = (title: string) => {
      const { unmount } = renderWithIntl(<VerifyResult view={{ ...valid, title }} />)
      const classes = screen.getByText(title).className
      unmount()
      return classes
    }
    expect(size('Чистый двор')).toContain('text-title')
    expect(size('Качество питьевой воды '.repeat(5).trim())).toContain('text-heading')
  })

  it('has a picture for every answer, and words in three languages', () => {
    const views = [valid, revoked, unknown, limited, broken]
    expect(Object.keys(VERIFY_ART).sort()).toEqual(views.map(({ status }) => status).sort())
    for (const [locale, messages] of [
      ['ru', ru],
      ['kk', kk],
      ['en', en],
    ] as const)
      for (const view of views) {
        const { container, unmount } = render(
          <NextIntlClientProvider
            locale={locale}
            messages={messages}
            timeZone="Asia/Almaty"
            onError={(error) => {
              throw error
            }}
          >
            <VerifyResult view={view} />
          </NextIntlClientProvider>,
        )
        expect(container.textContent).not.toMatch(/verify\.|certificates\.|errors\.|[{}]/)
        unmount()
      }
  })
})
