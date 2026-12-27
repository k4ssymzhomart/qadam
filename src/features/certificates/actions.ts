'use server'
// «Проверить сертификат» on /verify (P5-S21): for everybody, with or without an account. P7 builds the page of a code.
import { redirect } from 'next/navigation'
import type { ActionResult } from '@/lib/errors'
import { normalizeCertificateCode } from './code'

/** Only what has the shape of a code becomes an address; whether it exists says the page it leads to. */
export async function goToCertificate(input: unknown): Promise<ActionResult> {
  const typed = (input as { code?: unknown } | null)?.code
  const code = typeof typed === 'string' ? normalizeCertificateCode(typed) : null
  if (!code) return { ok: false, error: { key: 'verify.wrongFormat', field: 'code' } }
  redirect(`/verify/${code}`)
}
