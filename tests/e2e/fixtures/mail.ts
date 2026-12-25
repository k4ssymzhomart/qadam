// The letters of local Auth, read from the mail catcher of `supabase start`.
import { expect, test, type APIRequestContext } from '@playwright/test'
import { BASE_URL } from '../helpers'

const MAIL = 'http://127.0.0.1:54324'

/** CI without the mail catcher skips the test instead of failing it. */
export async function needsMail(request: APIRequestContext) {
  const up = await request.get(`${MAIL}/api/v1/info`).catch(() => null)
  test.skip(!up?.ok(), `the local mail catcher does not answer on ${MAIL}`)
}

/** The newest letter to an address: its six digits and its link. */
export async function letterTo(request: APIRequestContext, email: string): Promise<{ code: string; link: string }> {
  let html = ''
  let subject = ''
  await expect(async () => {
    const found = await (await request.get(`${MAIL}/api/v1/search?query=${encodeURIComponent(`to:${email}`)}`)).json()
    const letter = await (await request.get(`${MAIL}/api/v1/message/${found.messages[0].ID}`)).json()
    ;({ HTML: html, Subject: subject } = letter)
  }).toPass({ timeout: 15_000 })
  // Letters carry the address of `pnpm dev`; the suite runs on its own port
  const link = new URL(/href="([^"]+)"/.exec(html)![1]!.replaceAll('&amp;', '&'))
  link.port = new URL(BASE_URL).port
  link.searchParams.set('next', link.searchParams.get('next')!.replace('http://localhost:3000', BASE_URL))
  return { code: /\b\d{6}\b/.exec(subject)?.[0] ?? '', link: link.href }
}
