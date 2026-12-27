// @vitest-environment node
import { describe, expect, it } from 'vitest'
import { parseCouponCode } from '../../../src/features/launch/parse-code'
import { newCoupon, planScans, SCANNERS, SHAPES, type LoadItem } from '../../../scripts/launch/load-plan'

// The counts of docs/04 §8.3 and §8.6. LT-1 proves nothing when its own arithmetic is wrong, so they are written out here
// and played through once more with the rules of redeem_coupon.
const EXPECT = {
  redeem: { redeemed: 300, used_other: 130, used_self: 30, scan_rows: 460 },
  smoke: { redeemed: 30, used_other: 20, used_self: 0, scan_rows: 50 },
}

describe.each(['redeem', 'smoke'] as const)('planScans for %s', (mode) => {
  const coupons = Array.from({ length: EXPECT[mode].redeemed }, newCoupon)
  const { items, herd, expect: planned } = planScans(coupons, SHAPES[mode])
  const couponOf = ({ code }: LoadItem) => {
    const parsed = parseCouponCode(code)
    return coupons.findIndex((c) => (parsed?.kind === 'token' ? c.token : c.shortCode) === parsed?.value)
  }

  it('expects the counts of the runbook', () => {
    expect(planned).toEqual(EXPECT[mode])
    expect(items).toHaveLength(EXPECT[mode].scan_rows)
  })

  it('gives these counts in whatever order the scans arrive', () => {
    for (const order of [items, items.toReversed(), items.toSorted((a, b) => a.code.localeCompare(b.code))]) {
      const redeemer = new Map<number, number>()
      const seen = { redeemed: 0, used_other: 0, used_self: 0, scan_rows: 0 }
      for (const item of order) {
        const coupon = couponOf(item)
        expect(coupon).toBeGreaterThanOrEqual(0)
        const by = redeemer.get(coupon)
        seen.scan_rows++
        if (by === undefined) {
          redeemer.set(coupon, item.scanner)
          seen.redeemed++
        } else if (by === item.scanner) seen.used_self++
        else seen.used_other++
      }
      expect(seen).toEqual(EXPECT[mode])
    }
  })

  it('starts with the herd: every scanner on the same coupon at once', () => {
    expect(herd).toHaveLength(mode === 'redeem' ? 20 : 5)
    herd.forEach((token, i) => {
      const together = items.slice(i * SCANNERS, (i + 1) * SCANNERS)
      expect(together.map((item) => parseCouponCode(item.code)?.value)).toEqual(Array(SCANNERS).fill(token))
      expect(together.map((item) => item.scanner)).toEqual([0, 1, 2, 3, 4])
    })
  })

  it('mixes links, bare tokens and typed codes', () => {
    const pool = items.slice(herd.length * SCANNERS)
    const share = (test: (code: string) => boolean) => pool.filter((i) => test(i.code)).length / pool.length
    expect(share((c) => c.length === 22)).toBeCloseTo(0.1, 1)
    expect(share((c) => c.length === 8)).toBeGreaterThan(0.03)
    expect(share((c) => c.length === 8)).toBeLessThan(0.1)
  })

  it('stays under the 120 scans and 30 typed codes that one scanner may send in a minute', () => {
    for (let scanner = 0; scanner < SCANNERS; scanner++) {
      const own = items.filter((i) => i.scanner === scanner)
      expect(own.length).toBeLessThanOrEqual(92)
      expect(own.filter((i) => i.code.length === 8).length).toBeLessThan(30)
    }
  })
})

it('makes tokens and backup codes the way the database checks them', () => {
  for (let i = 0; i < 500; i++) {
    const { token, shortCode } = newCoupon()
    expect(token).toMatch(/^[A-Za-z0-9_-]{22}$/)
    expect(shortCode).toMatch(/^[0-9A-HJKMNP-TV-Z]{8}$/)
  }
})
