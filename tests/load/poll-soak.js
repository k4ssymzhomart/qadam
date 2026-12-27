// LT-4: three minutes of open coupon cards, one admin board and visitors of /go (docs/04 §8.6). After LT-3 and LT-2.
//   ADMIN_EMAIL=… ADMIN_PASSWORD=… SITE_URL=https://<preview> \
//     k6 run -e SUPABASE_URL=… -e SUPABASE_PUBLISHABLE_KEY=… tests/load/poll-soak.js
// A preview sits behind Vercel's protection: VERCEL_AUTOMATION_BYPASS_SECRET lets the visitors in.
import http from 'k6/http'
import { sleep } from 'k6'
import { SharedArray } from 'k6/data'
import exec from 'k6/execution'
import { Counter, Trend } from 'k6/metrics'

const API = __ENV.SUPABASE_URL
const HOLDERS = 250
const { campaign } = JSON.parse(open('./.out/meta.json'))
const people = new SharedArray('people', () =>
  open('./.out/claim-tokens.json')
    .split('\n')
    .filter(Boolean)
    .map((line) => JSON.parse(line)),
)
const errors = new Counter('errors')
const restMs = new Trend('rest_ms', true)
const pageMs = new Trend('page_ms', true)

const duration = '3m'
export const options = {
  scenarios: {
    cards: { executor: 'constant-vus', vus: HOLDERS, duration, exec: 'card' },
    board: { executor: 'constant-vus', vus: 1, duration, exec: 'board' },
    pages: { executor: 'constant-arrival-rate', rate: 5, timeUnit: '1s', duration, preAllocatedVUs: 25, exec: 'page' },
  },
  thresholds: { errors: ['count==0'], rest_ms: ['p(95)<500'], page_ms: ['p(95)<1500'] },
}

const as = (jwt) => ({
  headers: {
    apikey: __ENV.SUPABASE_PUBLISHABLE_KEY,
    'Content-Type': 'application/json',
    ...(jwt && { Authorization: `Bearer ${jwt}` }),
  },
})

/** Who holds which coupon. Only the admin can read all of them. */
export function setup() {
  const { ADMIN_EMAIL: email, ADMIN_PASSWORD: password, SITE_URL } = __ENV
  if (!email || !password || !SITE_URL) throw new Error('Set ADMIN_EMAIL, ADMIN_PASSWORD and SITE_URL as above')
  const signIn = http.post(`${API}/auth/v1/token?grant_type=password`, JSON.stringify({ email, password }), as())
  if (signIn.status !== 200) throw new Error(`The admin cannot sign in: HTTP ${signIn.status}`)
  const admin = signIn.json('access_token')
  const coupons = http.get(`${API}/rest/v1/coupons?select=id,user_id&campaign_id=eq.${campaign.id}`, as(admin)).json()
  const index = new Map() // a SharedArray has an index and a length, no map()
  for (let i = 0; i < people.length; i++) index.set(people[i].id, i)
  const cards = coupons.map(({ id, user_id }) => ({ coupon: id, person: index.get(user_id) }))
  if (cards.length !== HOLDERS || cards.some(({ person }) => person === undefined))
    throw new Error(`${cards.length} of ${HOLDERS} coupons: run auth-burst.js and claim.js of this seed first`)
  return { admin, cards }
}

/** One error unless the answer is what the page needs; a body that cannot be read is an error too. */
function expectAnswer(res, isGood) {
  let good = false
  try {
    good = res.status === 200 && isGood(res)
  } finally {
    if (!good) errors.add(1)
  }
}

export function card({ cards }) {
  if (!exec.vu.iterationInScenario) sleep(Math.random() * 4) // cards are not all opened in the same second
  const { coupon, person } = cards[exec.scenario.iterationInTest % cards.length]
  const res = http.get(`${API}/rest/v1/coupons?select=status,redeemed_at&id=eq.${coupon}`, as(people[person].jwt))
  restMs.add(res.timings.duration)
  expectAnswer(res, () => res.json().length === 1)
  sleep(4)
}

export function board({ admin }) {
  const body = JSON.stringify({ p_campaign_id: campaign.id })
  const res = http.post(`${API}/rest/v1/rpc/campaign_live_stats`, body, as(admin))
  restMs.add(res.timings.duration)
  expectAnswer(res, () => res.json('issued') === HOLDERS)
  sleep(2)
}

export function page() {
  const bypass = __ENV.VERCEL_AUTOMATION_BYPASS_SECRET
  // No redirects: the sign-in page of the protection answers 200 as well
  const res = http.get(`${__ENV.SITE_URL}/go/${campaign.slug}`, {
    redirects: 0,
    headers: bypass ? { 'x-vercel-protection-bypass': bypass } : {},
  })
  pageMs.add(res.timings.duration)
  expectAnswer(res, () => true)
}
