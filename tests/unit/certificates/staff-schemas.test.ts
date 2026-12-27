import { describe, expect, it } from 'vitest'
import { Award, Correction, hoursToSend, Revocation } from '@/features/certificates/staff-schemas'

const code = 'QDM-7F3K-9X2M'
const userId = '11111111-1111-4111-8111-111111111111'

describe('input of the certificate actions', () => {
  it('writes a code as it is stored', () => {
    expect(Revocation.parse({ code: 'qdm7f3k9x2m', reason: 'Ошибка' })).toEqual({ code, reason: 'Ошибка' })
    expect(Revocation.safeParse({ code: 'QDM-7F3K', reason: 'Ошибка' }).success).toBe(false)
  })

  it('counts what can be seen: 3 to 200 characters for a title, 3 to 500 for a reason', () => {
    const title = (value: string) => Award.safeParse({ userId, title: value }).success
    expect([title('За'), title('\u200b\u200b\u200bЗа'), title('За я'), title('я'.repeat(200))]).toEqual([
      false,
      false,
      true,
      true,
    ])
    expect(title('я'.repeat(201))).toBe(false)
    expect(Revocation.safeParse({ code, reason: 'я'.repeat(500) }).success).toBe(true)
    expect(Revocation.safeParse({ code, reason: 'я'.repeat(501) }).success).toBe(false)
  })

  it('takes whole and half hours of a day', () => {
    const hours = (value: unknown) => Correction.safeParse({ code, reason: 'Ошибка', hours: value }).success
    expect([0, 0.5, 24, undefined].map(hours)).toEqual([true, true, true, true])
    expect([0.25, 24.5, -0.5, '2', null, Infinity].map(hours)).toEqual(Array(6).fill(false))
  })
})

describe('hoursToSend', () => {
  it.each([
    ['nothing was changed', 3, { hours: 3, bookedHours: 3 }, undefined],
    ['a certificate for taking part stays one', 0, { hours: null, bookedHours: 0 }, undefined],
    ['other hours', 1.5, { hours: 3, bookedHours: 3 }, 1.5],
    ['no hours any more', 0, { hours: 3, bookedHours: 3 }, 0],
    // «Изменить часы» came first: the certificate still says 3
    ['the certificate is brought in line with the account', 2, { hours: 3, bookedHours: 2 }, 2],
    ['the account is brought in line with the certificate', 3, { hours: 3, bookedHours: 2 }, 3],
    ['hours have no place on it', 0, { hours: null, bookedHours: null }, undefined],
  ])('%s', (_name, chosen, certificate, sent) => {
    expect(hoursToSend(chosen, certificate)).toBe(sent)
  })
})
