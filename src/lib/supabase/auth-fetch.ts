// The network under every client that holds a session (docs/04 §3.4, FM-18, FM-19). A whole school shares one address, so Auth
// answers 429 to perfectly normal requests. auth-js takes that for a refusal: it deletes a session that has run out, and the
// proof that a sign-in at Google was begun in this browser. Both happen inside the library, so the waiting is done below it.

const RETRIES = 3
/** With a random part: three hundred phones must not come back in the same second. */
const aMoment = () => new Promise<void>((done) => setTimeout(done, 1_500 + Math.random() * 1_500))
/** What the library itself takes for «ask again later», without touching the session */
const notNow = () => new Response(null, { status: 503 })

const grantOf = (input: Parameters<typeof fetch>[0]) =>
  /\/auth\/v1\/token\?grant_type=(\w+)/.exec(input instanceof Request ? input.url : String(input))?.[1]

export const authFetch: typeof fetch = async (input, init) => {
  switch (grantOf(input)) {
    case 'refresh_token':
      return renew(() => fetch(input, init))
    case 'pkce':
      return comeBack(() => fetch(input, init))
    default:
      return fetch(input, init)
  }
}

/** After a 5xx the library repeats a renewal by itself, for half a minute. */
async function renew(ask: () => Promise<Response>): Promise<Response> {
  const answer = await ask()
  if (answer.status !== 429) return answer
  await aMoment()
  return notNow()
}

/** The return from Google: the library asks once, and then the proof is gone. */
async function comeBack(ask: () => Promise<Response>): Promise<Response> {
  let codeSpent = false
  for (let left = RETRIES; ; left--) {
    const answer = await ask().catch(notNow)
    // A broken answer may have used up the code: then the next refusal is about that, not about this browser
    if (answer.status !== 429 && answer.status < 500) return answer.ok || !codeSpent ? answer : notNow()
    if (left === 0) return answer
    codeSpent ||= answer.status !== 429
    await aMoment()
  }
}
