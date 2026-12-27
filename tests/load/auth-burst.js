// LT-3: 300 password sign-ins from one address in a minute, like a school behind its NAT (docs/04 §8.5).
//   K6_CONSOLE_OUTPUT=tests/load/.out/claim-tokens.json K6_LOG_FORMAT=raw \
//     k6 run -e SUPABASE_URL=… -e SUPABASE_PUBLISHABLE_KEY=… tests/load/auth-burst.js      after seed-load.ts claim
// A VU cannot write files: every token leaves as a line of the console, and K6_CONSOLE_OUTPUT puts these lines into the
// file that claim.js and poll-soak.js read.
import http from 'k6/http'
import { sleep } from 'k6'
import { SharedArray } from 'k6/data'
import exec from 'k6/execution'
import { Counter, Trend } from 'k6/metrics'

if (!__ENV.K6_CONSOLE_OUTPUT || __ENV.K6_LOG_FORMAT !== 'raw')
  throw new Error('Set K6_CONSOLE_OUTPUT and K6_LOG_FORMAT=raw as above, or the tokens end up on the screen')

const users = new SharedArray('users', () => JSON.parse(open('./.out/items.json')))
const signedIn = new Counter('signed_in')
const refused = new Counter('refused')
const retried = new Counter('retried_429')
const signInMs = new Trend('sign_in_ms', true)

export const options = {
  scenarios: {
    // A minute, and a second for the last sign-in; an iteration that finds nobody left does nothing
    burst: { executor: 'constant-arrival-rate', rate: 5, timeUnit: '1s', duration: '61s', preAllocatedVUs: 100 },
  },
  thresholds: {
    signed_in: [`count==${users.length}`],
    refused: ['count==0'], // also a 429 after the last retry
    sign_in_ms: ['p(95)<2000'],
  },
}

export default function signIn() {
  const user = users[exec.scenario.iterationInTest]
  if (!user) return
  const headers = { apikey: __ENV.SUPABASE_PUBLISHABLE_KEY, 'Content-Type': 'application/json' }
  let res
  // Like the app (docs/04 §3.4): after a 429 at most three more attempts, 1.5–3 s apart
  for (let attempt = 0; attempt < 4; attempt++) {
    if (attempt) {
      retried.add(1)
      sleep(1.5 + Math.random() * 1.5)
    }
    res = http.post(`${__ENV.SUPABASE_URL}/auth/v1/token?grant_type=password`, JSON.stringify(user), { headers })
    signInMs.add(res.timings.duration)
    if (res.status !== 429) break
  }
  if (res.status !== 200) {
    refused.add(1)
    return
  }
  console.log(JSON.stringify({ id: res.json('user.id'), jwt: res.json('access_token') }))
  signedIn.add(1)
}
