'use server'
// Dev-only helpers for /dev (404 in production). Sample copy in src/app/dev/** may be hard-coded (P1 §6.4).
import { refresh } from 'next/cache'
import { cookies } from 'next/headers'

export async function setPseudoLocale(on: boolean): Promise<void> {
  if (process.env.VERCEL_ENV === 'production') return
  const store = await cookies()
  if (on) store.set('qadam_pseudo', '1', { path: '/', sameSite: 'lax' })
  else store.delete('qadam_pseudo')
  refresh()
}
