// Whose password an account keeps when its address is confirmed (US-AUTH-03). Auth stores the first password of an
// address that is not confirmed yet, whoever typed it: a stranger could sign up with somebody's address and wait until
// its owner opens the letter. So a link keeps a password only in the browser that chose it. Until it is replaced, the
// database refuses password sign-ins (20261224000200_sign_up_guards.sql).
import 'server-only'
import { createHash, randomBytes, randomUUID } from 'node:crypto'
import type { SupabaseClient, User, UserAttributes } from '@supabase/supabase-js'
import { cookies, headers } from 'next/headers'
import type { Database } from '@/lib/supabase/types'
import { withAuthRetry } from './retry'

/** `<account>.<address>`: whose sign-up form this browser sent. A short hash stands for the address. */
const SIGNED_UP = 'qadam_signup'
/** Our clock against the one of Auth. The second sign-up of an address gets no answer with a user for 60 s. */
const CLOCK_SKEW_MS = 5_000
/** The first confirmation signs in at the same moment; a later link comes with a letter of its own, 60 s on. */
const SAME_MOMENT_MS = 10_000

const hashOf = (email = '') => createHash('sha256').update(email.toLowerCase()).digest('hex').slice(0, 16)

async function remember(account: string, email: string) {
  ;(await cookies()).set(SIGNED_UP, `${account}.${hashOf(email)}`, {
    path: '/',
    maxAge: 7 * 86_400,
    httpOnly: true,
    sameSite: 'lax',
    secure: (await headers()).get('x-forwarded-proto')?.startsWith('https') ?? false,
  })
}

/** The account that this browser created with a password for the address, or a random id when it only typed one. */
async function signedUpHere(email?: string): Promise<string | undefined> {
  const [account, address] = (await cookies()).get(SIGNED_UP)?.value.split('.') ?? []
  return address === hashOf(email) ? account : undefined
}

/**
 * After every sign-up with a password. The cookie looks the same when there is no account of this browser to name, so it
 * does not tell who is registered.
 */
export async function rememberSignUp(email: string, user: User | null, askedAt: number): Promise<void> {
  const own = user && Date.parse(user.created_at) > askedAt - CLOCK_SKEW_MS
  await remember(own ? user.id : randomUUID(), email)
}

/**
 * After a request for a code or a reset. Auth forgets the password of an address that is not confirmed yet: at once with
 * a code, with a reset when its letter is opened. So the password of this browser does not count any more.
 */
export async function forgetSignUp(email: string): Promise<void> {
  if (await signedUpHere(email)) await remember(randomUUID(), email)
}

const confirmedNow = (user: User) =>
  Date.parse(user.last_sign_in_at ?? '') - Date.parse(user.email_confirmed_at ?? '') <= SAME_MOMENT_MS

/**
 * Once the address is confirmed, the cookie has done its work. `typed`: somebody chose a password on our form, here or in
 * another browser. The field is only good for the note in onboarding, because whoever signs up can write it. It belongs
 * to the account, so it outlives this browser and a letter that a mail scanner opened first.
 */
async function takeSignUp(user: User) {
  const account = await signedUpHere(user.email)
  if (account) (await cookies()).delete(SIGNED_UP)
  return { own: account === user.id, typed: Boolean(account) || user.user_metadata.password_set === true }
}

async function change(supabase: SupabaseClient<Database>, attributes: UserAttributes) {
  const { error } = await withAuthRetry(() => supabase.auth.updateUser(attributes))
  if (error && error.code !== 'same_password') console.error({ scope: 'auth.first_password', code: error.code })
  return error
}

/** With the session of a link: replaces a password that this browser did not choose. */
export async function settleAfterLink(supabase: SupabaseClient<Database>, user: User): Promise<void> {
  if (!confirmedNow(user)) return
  const { own, typed } = await takeSignUp(user)
  if (own) return
  const attributes = {
    password: randomBytes(32).toString('base64url'),
    ...(typed && { data: { password_set: false } }),
  }
  // Whatever went wrong, the other password must go
  if (await change(supabase, attributes)) await change(supabase, attributes)
}

/** With the session of a code: the password typed last counts, if the sign-up page still has it. */
export async function settleAfterCode(supabase: SupabaseClient<Database>, user: User, password?: string) {
  const { typed } = await takeSignUp(user)
  if (password) await change(supabase, { password, data: { password_set: true } })
  else if (typed && confirmedNow(user)) await change(supabase, { data: { password_set: false } })
}

/** The password of the sign-up form does not work. Asks Auth: the token of this session is older than the field. */
export async function hasToSetPassword(supabase: SupabaseClient<Database>): Promise<boolean> {
  const { data } = await supabase.auth.getUser()
  return data.user?.user_metadata.password_set === false
}
