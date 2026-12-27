import type { CheckedAt, VerifyView } from '@/features/certificates/staff-types'

// One answer of each kind to «Проверить», for the tests of the screens that show it (P7-S2).
type ValidView = Extract<VerifyView, { status: 'valid' }>
export const CODE = 'QDM-7F3K-9X2M'
/** On 27 December 2026 */
export const at = (time: string): CheckedAt => ({
  date: { ru: '27 дек. 2026 г.', kk: '2026 ж. 27 жел.', en: '27 Dec 2026' },
  time,
})
const checkedAt = at('01:30')

export const valid: ValidView = {
  status: 'valid',
  code: CODE,
  kind: 'volunteer_hours',
  title: 'Чистый двор',
  holder: 'Аружан С.',
  hoursLabel: '2,5',
  issuedOn: '19 декабря 2026 г.',
  school: 'Школа BINOM',
  signatory: 'Нурланова Айгуль Сериковна, завуч',
  partners: [{ name: 'BI Group', sealUrl: null }],
  checkedAt,
}
export const revoked: VerifyView = {
  status: 'revoked',
  code: CODE,
  revokedOn: '20 декабря 2026 г.',
  byOwner: false,
  checkedAt,
}
export const unknown: VerifyView = { status: 'not_found', checkedAt }
export const limited: VerifyView = { status: 'rate_limited' }
export const broken: VerifyView = { status: 'error' }
