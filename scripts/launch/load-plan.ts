// What LT-1 and the production smoke scan (docs/04 §8.3 items 3 and 4, §8.6), pure so that its arithmetic is tested.
import { randomBytes, randomInt } from 'node:crypto'

export type LoadCoupon = { token: string; shortCode: string }
/** One call of redeem_coupon: what the camera or the keyboard gives, and the index of the scanner in scanners.json. */
export type LoadItem = { code: string; scanner: number }
export type LoadExpect = { redeemed: number; used_other: number; used_self: number; scan_rows: number }

export const SCANNERS = 5
/** Coupons that all scanners scan at once; coupons that a second scanner scans too; coupons that one scanner sends twice. */
export const SHAPES = {
  redeem: { herd: 20, duplicates: 50, retries: 30 },
  smoke: { herd: 5, duplicates: 0, retries: 0 },
}

const CROCKFORD = '0123456789ABCDEFGHJKMNPQRSTVWXYZ'

/** A token and a backup code like those of private.issue_coupon: 128 bits, and 40 bits as 8 Crockford characters. */
export function newCoupon(): LoadCoupon {
  let bits = randomBytes(5).readUIntBE(0, 5)
  let shortCode = ''
  for (let i = 0; i < 8; i++) {
    shortCode += CROCKFORD[bits % 32]
    bits = Math.floor(bits / 32)
  }
  return { token: randomBytes(16).toString('base64url'), shortCode }
}

function shuffle<T>(list: T[]): T[] {
  const out = [...list]
  for (let i = out.length - 1; i > 0; i--) {
    const j = randomInt(i + 1)
    ;[out[i], out[j]] = [out[j]!, out[i]!]
  }
  return out
}

/** The scans in their order, with the counts that must come out of them in whatever order they arrive. */
export function planScans(
  coupons: LoadCoupon[],
  shape: (typeof SHAPES)[keyof typeof SHAPES],
): { items: LoadItem[]; herd: string[]; expect: LoadExpect } {
  const link = ({ token }: LoadCoupon) => `https://qadam.vercel.app/coupon/${token}`
  const herd = coupons.slice(0, shape.herd)
  const once = coupons.slice(shape.herd).map((coupon, i) => ({ coupon, scanner: i % SCANNERS }))
  const duplicates = once
    .slice(0, shape.duplicates)
    .map(({ coupon, scanner }) => ({ coupon, scanner: (scanner + 1) % SCANNERS }))
  const retries = once.slice(shape.duplicates, shape.duplicates + shape.retries)

  const items = [
    ...herd.flatMap((coupon) => Array.from({ length: SCANNERS }, (_, scanner) => ({ code: link(coupon), scanner }))),
    // About 5 % typed codes and 10 % bare tokens, the rest links as the camera reads them
    ...shuffle([...once, ...duplicates, ...retries]).map(({ coupon, scanner }, i) => ({
      code: i % 20 === 0 ? coupon.shortCode : i % 10 === 5 ? coupon.token : link(coupon),
      scanner,
    })),
  ]
  return {
    items,
    herd: herd.map((coupon) => coupon.token),
    expect: {
      redeemed: coupons.length,
      used_other: shape.herd * (SCANNERS - 1) + shape.duplicates,
      used_self: shape.retries,
      scan_rows: items.length,
    },
  }
}
