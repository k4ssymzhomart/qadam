// LT-2: 300 people claim 250 coupons, 20 of them twice at once (docs/04 §8.4).
//   k6 run -e SUPABASE_URL=… -e SUPABASE_PUBLISHABLE_KEY=… tests/load/claim.js      after auth-burst.js: it has the tokens
// Then tests/load/assert-claim.sql.
import http from 'k6/http'
import { SharedArray } from 'k6/data'
import exec from 'k6/execution'
import { Counter, Trend } from 'k6/metrics'

const { campaign } = JSON.parse(open('./.out/meta.json'))
const users = JSON.parse(open('./.out/items.json')).length
/** The token of each call: everybody once, every fifteenth person twice in a row. */
const calls = new SharedArray('calls', () => {
  const lines = open('./.out/claim-tokens.json').split('\n').filter(Boolean)
  const tokens = new Map(lines.map((line) => JSON.parse(line)).map(({ id, jwt }) => [id, jwt])) // a second LT-3 appends
  if (tokens.size !== users) throw new Error(`${tokens.size} of ${users} people have a token: run auth-burst.js again`)
  return [...tokens.values()].flatMap((jwt, i) => (i % 15 ? [jwt] : [jwt, jwt]))
})
const answered = new Counter('answered')
const withCoupon = new Counter('with_coupon')
const outOfStock = new Counter('out_of_stock')
const unexpected = new Counter('unexpected')
const rpcMs = new Trend('rpc_ms', true)

export const options = {
  scenarios: { race: { executor: 'shared-iterations', vus: 50, iterations: calls.length, maxDuration: '3m' } },
  thresholds: { unexpected: ['count==0'], answered: [`count==${calls.length}`] },
}

export default function claim() {
  const url = `${__ENV.SUPABASE_URL}/rest/v1/rpc/issue_launch_coupon`
  const res = http.post(url, JSON.stringify({ p_campaign_slug: campaign.slug }), {
    headers: {
      apikey: __ENV.SUPABASE_PUBLISHABLE_KEY,
      Authorization: `Bearer ${calls[exec.scenario.iterationInTest]}`,
      'Content-Type': 'application/json',
    },
  })
  rpcMs.add(res.timings.duration)
  if (res.status === 200) withCoupon.add(1)
  else if (res.status === 400 && res.json('message') === 'out_of_stock') outOfStock.add(1)
  else {
    unexpected.add(1)
    return
  }
  answered.add(1)
}
