import { describe, expect, expectTypeOf, it } from 'vitest'
import {
  readScan,
  screenFor,
  type RedeemRow,
  type ResultScreen,
  type ScanReason,
  type ScanResult,
} from '@/features/launch/scan-contract'
import type { Database } from '@/lib/supabase/types'

const TOKEN = 'AbCdEfGhIjKlMnOpQrSt_-'
const UNKNOWN = { screen: 'unknown' }

const row = (over: Partial<RedeemRow>): RedeemRow => ({
  result: 'redeemed',
  reason: null,
  redeemed_at: '2026-12-28T06:15:00.123456+00:00',
  seconds_since_redeemed: 0,
  redeemed_by_me: true,
  redeemed_by_name: 'Тимур А.',
  holder_first_name: null,
  holder_grade: null,
  campaign_title: 'Буфет · BINOM',
  campaign_id: '60000000-0000-4000-a000-000000000001',
  is_test: false,
  scan_ref: 1,
  ...over,
})

it('RedeemRow has the columns that redeem_coupon returns, by the generated types', () => {
  type Returned = Database['public']['Functions']['redeem_coupon']['Returns'][number]
  expectTypeOf<keyof RedeemRow>().toEqualTypeOf<keyof Returned>()
  expectTypeOf<ScanResult>().toEqualTypeOf<Returned['result']>()
})

describe('screenFor (docs/04 §5.9)', () => {
  it.each<[ScanResult, ScanReason | null, ResultScreen]>([
    ['redeemed', null, 'valid'],
    ['invalid', 'unknown_code', 'unknown'],
    ['invalid', 'void', 'void'],
    ['campaign_closed', 'stopped', 'closed'],
    ['campaign_closed', 'not_started', 'closed'],
    ['campaign_closed', 'ended', 'closed'],
    ['not_authorized', 'no_grant', 'noAccess'],
    ['not_authorized', 'wrong_campaign', 'noAccess'],
    ['not_authorized', 'self_redeem', 'noAccess'],
  ])('%s, %s → %s', (result, reason, screen) => expect(screenFor(row({ result, reason }))).toBe(screen))

  it.each<[string, Partial<RedeemRow>, ResultScreen]>([
    ['by me, 59 s ago', { redeemed_by_me: true, seconds_since_redeemed: 59 }, 'givenByYou'],
    ['by me, 60 s ago', { redeemed_by_me: true, seconds_since_redeemed: 60 }, 'used'],
    ['by me, 61 s ago', { redeemed_by_me: true, seconds_since_redeemed: 61 }, 'used'],
    // The second scan waited for the lock of the first: its own clock started before the coupon was used
    ['by me, a moment before', { redeemed_by_me: true, seconds_since_redeemed: -1 }, 'givenByYou'],
    ['by me, at a time nobody knows', { redeemed_by_me: true, seconds_since_redeemed: null }, 'used'],
    ['by somebody else, just now', { redeemed_by_me: false, seconds_since_redeemed: 0 }, 'used'],
  ])('already used %s', (_, over, screen) => expect(screenFor(row({ result: 'already_used', ...over }))).toBe(screen))

  it('is green for nothing but a committed redemption and my own repeat', () => {
    const results: ScanResult[] = ['already_used', 'invalid', 'not_authorized', 'campaign_closed']
    for (const result of results)
      expect(screenFor(row({ result, reason: null, redeemed_by_me: false, seconds_since_redeemed: 1 }))).not.toMatch(
        /valid|givenByYou/,
      )
  })
})

describe('readScan: what the phone knows without the server', () => {
  it.each([
    ['the QR of a coupon', `https://qadam.example/coupon/${TOKEN}`, TOKEN],
    ['a bare token', TOKEN, TOKEN],
    ['a typed code', '7k2f-9qx3', '7K2F9QX3'],
  ])('%s is a value for redeem_coupon', (_, text, value) => expect(readScan(text)).toEqual({ value }))

  it('gives one value for every way to write one code, so that a repeat is known as one', () => {
    for (const text of ['7K2F-9QX0', '7k2f 9qx0', ' 7K2F9QXO\n', '7K2F-9QXo'])
      expect(readScan(text)).toEqual({ value: '7K2F9QX0' })
  })

  it.each([
    ['the slide', 'https://qadam.example/go/binom'],
    ['the poster', 'https://qadam.example/go/launch-2026?src=poster'],
  ])('knows the address of /go on %s', (_, text) => expect(readScan(text)).toEqual({ screen: 'registrationQr' }))

  it.each([
    ['a payment in a shop', 'https://pay.kaspi.kz/pay/abcdefgh'],
    ['a menu', 'https://menu.example/ru/table/12?utm_source=qr'],
    ['a Wi-Fi network', 'WIFI:T:WPA;S:School;P:12345678;;'],
    ['a business card', 'BEGIN:VCARD\nFN:A B\nTEL:+77010000000\nEND:VCARD'],
    ["a participant's QR of an action", 'qadam:p:seedAruParticipant0001'],
    ['a certificate', 'https://qadam.example/verify/QDM-7K2F-9QX3'],
    ['an empty QR', ''],
    ['a very long QR', 'Z'.repeat(3000)],
  ])('%s is no coupon', (_, text) => expect(readScan(text)).toEqual(UNKNOWN))
})
