import { describe, expect, it } from 'vitest'
import { parseScanPayload } from '@/components/qr/parse-scan-payload'
import { isRegistrationQr, parseCouponCode } from '@/features/launch/parse-code'

const SITE = 'https://qadam.example'
const TOKEN = 'AbCdEfGhIjKlMnOpQrSt_-'
const PARTICIPANT = 'qadam:p:seedAruParticipant0001'
// The same "random" text on every run: digits and capitals that a short code is made of
const NOISE = Array.from({ length: 600 }, (_, i) => '0123456789ABCDEF'[(i * 7 + (i >> 3)) % 16]).join('')

describe('parseCouponCode (docs/04 §5.3)', () => {
  it.each([
    [`${SITE}/coupon/${TOKEN}`, { kind: 'token', value: TOKEN }],
    [`${SITE}/coupon/${TOKEN}?utm=x`, { kind: 'token', value: TOKEN }],
    [`${SITE}/coupon/${TOKEN}/`, { kind: 'token', value: TOKEN }],
    [`${SITE}/coupon/${TOKEN}#x`, { kind: 'token', value: TOKEN }],
    [TOKEN, { kind: 'token', value: TOKEN }],
    [` ${TOKEN}\n`, { kind: 'token', value: TOKEN }],
    ['7K2F-9QX3', { kind: 'short', value: '7K2F9QX3' }],
    ['7k2f-9qx3', { kind: 'short', value: '7K2F9QX3' }],
    [' 7K2F 9QX3 ', { kind: 'short', value: '7K2F9QX3' }],
    ['7K2F-9QXO', { kind: 'short', value: '7K2F9QX0' }],
    ['7K2F-9QXI', { kind: 'short', value: '7K2F9QX1' }],
    ['7K2F-9QXL', { kind: 'short', value: '7K2F9QX1' }],
  ])('reads %j', (text, code) => expect(parseCouponCode(text)).toEqual(code))

  it.each([
    ['U is no letter of these codes', '7K2F-9QXU'],
    ['7 characters', '7K2F-9QX'],
    ['9 characters', '7K2F-9QX34'],
    ['a token of 21', `${SITE}/coupon/${TOKEN.slice(1)}`],
    ['a token of 23', `${SITE}/coupon/${TOKEN}x`],
    ['a registration link', `${SITE}/go/binom`],
    ['a payment link', 'https://pay.kaspi.kz/pay/abcdefgh'],
    ['nothing', ''],
    ['600 characters', NOISE],
  ])('refuses %s', (_, text) => expect(parseCouponCode(text)).toBeNull())

  it('knows a registration QR', () => {
    expect(isRegistrationQr(`${SITE}/go/binom`)).toBe(true)
    expect(isRegistrationQr(`${SITE}/go/launch-2026?src=slide`)).toBe(true)
    expect(isRegistrationQr(`${SITE}/go/`)).toBe(false)
    expect(isRegistrationQr(`${SITE}/coupon/${TOKEN}`)).toBe(false)
  })
})

describe('parseScanPayload (docs/03 §17.5)', () => {
  it('hands over the whole participant text', () => {
    expect(PARTICIPANT).toHaveLength('qadam:p:'.length + 22)
    expect(parseScanPayload(PARTICIPANT)).toEqual({ type: 'participant', token: PARTICIPANT })
    expect(parseScanPayload(` ${PARTICIPANT}\n`)).toEqual({ type: 'participant', token: PARTICIPANT })
  })

  it('knows coupons, links and codes', () => {
    const token = { type: 'coupon', code: { kind: 'token', value: TOKEN } }
    expect(parseScanPayload(`${SITE}/coupon/${TOKEN}`)).toEqual(token)
    expect(parseScanPayload(TOKEN)).toEqual(token)
    expect(parseScanPayload('7k2f-9qx3')).toEqual({ type: 'coupon', code: { kind: 'short', value: '7K2F9QX3' } })
  })

  it('knows the registration QR of the slide', () => {
    expect(parseScanPayload(`${SITE}/go/binom`)).toEqual({ type: 'registration' })
  })

  it.each([
    ['a participant token of 21', PARTICIPANT.slice(0, -1)],
    ['a participant token of 23', `${PARTICIPANT}2`],
    ['another prefix', PARTICIPANT.replace(':p:', ':x:')],
    ['text around the token', `x ${PARTICIPANT}`],
    ['a payment link', 'https://pay.kaspi.kz/pay/abcdefgh'],
    ['nothing', ''],
    ['600 characters', NOISE],
  ])('has no name for %s', (_, text) => expect(parseScanPayload(text)).toBeNull())
})
