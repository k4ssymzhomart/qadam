// A whole school shares one IP address, so Auth can answer 429 to a perfectly normal sign-in (docs/03 §4.4).
type AuthAnswer = { error: { status?: number; code?: string } | null }

const RETRIES = 3

/** `over_email_send_rate_limit` is a 60 s cooldown per address: no wait we can afford would outlast it. */
const isRateLimited = (e: AuthAnswer['error']) =>
  e !== null && e.code !== 'over_email_send_rate_limit' && (e.status === 429 || e.code === 'over_request_rate_limit')

export async function withAuthRetry<T extends AuthAnswer>(
  call: () => PromiseLike<T>,
  {
    sleep = (ms: number): Promise<void> => new Promise((done) => setTimeout(done, ms)),
    random = Math.random,
  }: { sleep?: (ms: number) => Promise<void>; random?: () => number } = {},
): Promise<T> {
  let answer = await call()
  for (let i = 0; i < RETRIES && isRateLimited(answer.error); i++) {
    await sleep(1500 + random() * 1500)
    answer = await call()
  }
  return answer
}
