// Input rules of the sign-in screens (P2 §5.5, §9.2). Shared by the client forms and the Server Actions.
import { z } from 'zod'

export const Email = z.string().trim().toLowerCase().max(254).pipe(z.email())

const squeeze = (v: string) => v.replace(/\s+/g, '')
export const Otp = z
  .string()
  .transform(squeeze)
  .pipe(z.string().regex(/^\d{6}$/))

/** For new passwords only. bcrypt reads 72 bytes, and a Cyrillic letter takes two. */
export const NewPassword = z
  .string()
  .min(8)
  .refine((v) => new TextEncoder().encode(v).length <= 72)

/** Six characters exactly as the school hands them out: no O→0 or I→1 swaps, the server hashes what was printed. */
export const SchoolCode = z
  .string()
  .transform((v) => squeeze(v).toUpperCase())
  .pipe(z.string().regex(/^[A-Z0-9]{6}$/))

/** `KOM-XXXX-XXXX` in any spelling, with or without the prefix, spaces and dashes (C6: no swaps here either). */
export const InviteCode = z.string().transform((v, ctx) => {
  const chars = v.toUpperCase().replace(/[\s-]+/g, '')
  const code = chars.length === 11 && chars.startsWith('KOM') ? chars.slice(3) : chars
  if (!/^[A-Z0-9]{8}$/.test(code)) {
    ctx.addIssue({ code: 'custom' })
    return z.NEVER
  }
  return `KOM-${code.slice(0, 4)}-${code.slice(4)}`
})
