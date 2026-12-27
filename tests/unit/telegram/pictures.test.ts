// @vitest-environment node
import { readFile } from 'node:fs/promises'
import { BarcodeDetector, prepareZXingModule, ZXING_WASM_VERSION } from 'barcode-detector/ponyfill'
import { afterAll, beforeAll, beforeEach, expect, it, vi } from 'vitest'
import { translatorsFor } from '@/features/notifications/translators'
import { createBot } from '@/features/telegram/bot'
import type { TelegramDeps, UserContext } from '@/features/telegram/commands'
import { sendCouponPhoto, type CouponDetails } from '@/features/telegram/coupon'
import { message, record, telegramServer, withBot } from './telegram'

// The codes that the bot sends, read by the decoder of our own scanner: a picture that nobody can scan is found here and not
// at the counter.
const read = async (image: ArrayBuffer | Uint8Array<ArrayBuffer>) => {
  const codes = await new BarcodeDetector({ formats: ['qr_code'] }).detect(new Blob([image]))
  return codes.map((code) => code.rawValue)
}
beforeAll(async () => {
  vi.stubGlobal('DOMRectReadOnly', class {}) // Node has none
  const wasm = await readFile(`public/vendor/zxing/${ZXING_WASM_VERSION}/zxing_reader.wasm`)
  await prepareZXingModule({ overrides: { wasmBinary: new Uint8Array(wasm).buffer }, fireImmediately: true })
})
afterAll(() => {
  vi.unstubAllGlobals()
  vi.unstubAllEnvs()
})
beforeEach(() => withBot())

const token = 'Aa1_-Aa1_-Aa1_-Aa1_-Aa1_-Aa1_-Aa1_-Aa1_-Aa1'
const coupon = {
  token,
  short_code: 'K7MP42QX',
  status: 'active',
  is_test: false,
  redeemed_at: null,
  campaigns: {
    slug: 'launch',
    status: 'live',
    prize_label: { ru: 'Пирожок' },
    redeem_location: {},
    registration_starts_at: '2020-01-01T00:00:00Z',
    registration_ends_at: '2090-01-01T00:00:00Z',
    redeem_ends_at: '2090-01-01T00:00:00Z',
    issuance_paused: false,
    max_coupons: 250,
    issued_count: 1,
  },
} as unknown as CouponDetails

it('the coupon holds the address that the counter scans', async () => {
  const { api, calls } = await telegramServer()
  expect(await sendCouponPhoto(api, 1, coupon, translatorsFor('ru'))).toBe('active')
  // `photo` names the part of the form with the file.
  const part = String(calls[0]!.payload.photo).replace('attach://', '')
  const { bytes } = calls[0]!.payload[part] as { bytes: () => Promise<ArrayBuffer> }
  expect(await read(await bytes())).toEqual([`http://localhost:3000/coupon/${token}`])
  expect(calls[0]!.payload.caption).toBe('Пирожок\nКод: K7MP-42QX') // no «Где:» without a place
})

it('/qr holds the code of the participant', async () => {
  const person = { user_id: 'u1', locale: 'ru', role: 'student', participant_qr: 'qadam:p:seedAruParticipant0001' }
  const bot = createBot({ userContext: async () => person as UserContext } as unknown as TelegramDeps)
  const calls = record(bot.api)
  await bot.handleUpdate(message('/qr'))
  const { fileData } = calls[0]!.payload.photo as { fileData: Uint8Array<ArrayBuffer> }
  expect(await read(fileData)).toEqual([person.participant_qr])
})
