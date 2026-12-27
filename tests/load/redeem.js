// LT-1 and the production smoke: every coupon is redeemed exactly once (docs/04 §8.3 verbatim, the counts from the seed).
//   k6 run -e SUPABASE_URL=… -e SUPABASE_PUBLISHABLE_KEY=… tests/load/redeem.js      seed-load.ts prints the line
// Then tests/load/assert.sql. Should k6 ever refuse iterationInTest, add -e PER_VU=1: ten items for every VU instead.
import http from 'k6/http'
import { check } from 'k6'
import { SharedArray } from 'k6/data'
import exec from 'k6/execution'
import { Counter, Trend } from 'k6/metrics'

const items = new SharedArray('items', () => JSON.parse(open('./.out/items.json')))
const scanners = new SharedArray('scanners', () => JSON.parse(open('./.out/scanners.json')))
const { expect } = JSON.parse(open('./.out/meta.json'))
const perVu = __ENV.PER_VU === '1'
const redeemed = new Counter('redeemed')
const usedOther = new Counter('used_other')
const usedSelf = new Counter('used_self')
const unexpected = new Counter('unexpected')
const rpcMs = new Trend('rpc_ms', true)

export const options = {
  scenarios: {
    burst: perVu
      ? { executor: 'per-vu-iterations', vus: items.length / 10, iterations: 10, maxDuration: '3m' }
      : { executor: 'shared-iterations', vus: 50, iterations: items.length, maxDuration: '3m' },
  },
  thresholds: {
    redeemed: [`count==${expect.redeemed}`], // exactly once per coupon
    used_other: [`count==${expect.used_other}`], // the herd and the duplicates
    used_self: [`count==${expect.used_self}`], // retries by the redeeming scanner → green «Уже выдано тобой»
    unexpected: ['count==0'],
    rpc_ms: ['p(95)<800'], // test-machine latency; day 7 measures the real network
  },
}

// The fallback walks the items in steps of all VUs, so the herd still arrives together
const index = () =>
  perVu ? exec.vu.iterationInScenario * (items.length / 10) + exec.vu.idInTest - 1 : exec.scenario.iterationInTest

export default function scan() {
  const it = items[index()]
  const res = http.post(`${__ENV.SUPABASE_URL}/rest/v1/rpc/redeem_coupon`, JSON.stringify({ p_token: it.code }), {
    headers: {
      apikey: __ENV.SUPABASE_PUBLISHABLE_KEY,
      Authorization: `Bearer ${scanners[it.scanner].jwt}`,
      'Content-Type': 'application/json',
    },
  })
  rpcMs.add(res.timings.duration)
  if (!check(res, { 'HTTP 200': (r) => r.status === 200 })) {
    unexpected.add(1)
    return
  }
  const row = res.json()[0]
  if (row.result === 'redeemed') redeemed.add(1)
  else if (row.result === 'already_used' && row.redeemed_by_me) usedSelf.add(1)
  else if (row.result === 'already_used') usedOther.add(1)
  else unexpected.add(1)
}
