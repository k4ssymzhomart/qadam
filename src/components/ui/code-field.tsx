'use client'

import { formatCertificateCode } from '@/features/certificates/code'
import { formatBackupCode } from '@/features/launch/backup-code'
import { cn } from '@/lib/cn'
import { latinLetters } from '@/lib/code-letters'
import { TextField, type TextFieldProps } from './text-field'

export type CodeMask = 'otp' | 'school' | 'invite' | 'certificate' | 'coupon'

/** What a code always begins with; the dash after it comes by itself. */
const PREFIX: Partial<Record<CodeMask, string>> = { invite: 'KOM', certificate: 'QDM' }
const FORMAT: Record<CodeMask, (raw: string) => string> = {
  otp: (raw) => raw.replace(/\D/g, '').slice(0, 6),
  // No O→0 or I→1 swaps in these two: the server compares them exactly as they were handed out.
  school: (raw) => latinLetters(raw.replace(/\s+/g, '')).slice(0, 6),
  invite: (raw) => {
    const prefix = PREFIX.invite!
    const chars = latinLetters(raw).replace(/[^\p{L}\p{N}]+/gu, '')
    // The prefix itself, half typed or being deleted, stays as it is.
    if (prefix.startsWith(chars)) return chars === prefix && raw.trimEnd().endsWith('-') ? `${prefix}-` : chars
    const body = chars.startsWith(prefix) ? chars.slice(prefix.length) : chars
    return [prefix, body.slice(0, 4), body.slice(4, 8)].filter(Boolean).join('-')
  },
  certificate: formatCertificateCode,
  coupon: formatBackupCode,
}
const FULL_LENGTH: Record<CodeMask, number> = { otp: 6, school: 6, invite: 13, certificate: 13, coupon: 9 }
const PLACEHOLDER: Partial<Record<CodeMask, string>> = {
  invite: 'KOM-XXXX-XXXX',
  certificate: 'QDM-XXXX-XXXX',
  coupon: 'XXXX-XXXX',
}

/** The text after an edit, and where the caret stands in it: `raw` and `caret` are what the browser made of `before`. */
function edited(mask: CodeMask, before: string, raw: string, caret: number, forwards: boolean) {
  const prefix = PREFIX[mask]
  const start = prefix ? prefix.length + 1 : 0
  const body = prefix && before.startsWith(prefix) ? before.slice(start) : ''
  let next = FORMAT[mask](raw)
  let at = Math.min(FORMAT[mask](raw.slice(0, caret)).length, next.length)
  // Inside the prefix nothing can be typed or deleted while something stands behind it.
  if (body && !raw.startsWith(prefix!) && raw.endsWith(body) && caret <= raw.length - body.length) {
    next = before
    at = raw.length < before.length ? caret : start
  }
  // «Delete» in front of a dash, which is back at once, goes past it.
  return { next, at: forwards && next === before ? at + 1 : at }
}

type Own = {
  mask: CodeMask
  value: string
  onValueChange: (value: string) => void
  /** Called with the code when its last character arrives, also from autofill or a paste. */
  onComplete?: (value: string) => void
  /** Read-only with the lock glyph while a rate limit holds. */
  locked?: boolean
}
export type CodeFieldProps = Own &
  Omit<TextFieldProps, keyof Own | 'type' | 'size' | 'inputMode' | 'autoComplete' | 'readOnly' | 'onChange'>

/** Entry for codes (docs/02 §5.5.3): an xl TextField with wide, equal-width characters. */
export function CodeField({ mask, value, onValueChange, onComplete, locked, className, ...rest }: CodeFieldProps) {
  const otp = mask === 'otp'
  return (
    <TextField
      autoCapitalize="characters"
      autoCorrect="off"
      spellCheck={false}
      enterKeyHint="go"
      placeholder={PLACEHOLDER[mask]}
      {...rest}
      size="xl"
      inputMode={otp ? 'numeric' : 'text'}
      autoComplete={otp ? 'one-time-code' : 'off'}
      pattern={otp ? '\\d{6}' : undefined}
      readOnly={locked}
      value={value}
      onChange={(e) => {
        const field = e.target
        const raw = field.value
        const forwards = (e.nativeEvent as InputEvent).inputType === 'deleteContentForward'
        const { next, at } = edited(mask, value, raw, field.selectionStart ?? raw.length, forwards)
        // A text that is written anew sends the caret to its end, also when React does it. Only in the field where somebody
        // is typing: Safari would give it the focus.
        if (next !== raw && field === document.activeElement) {
          field.value = next
          field.setSelectionRange(at, at)
        }
        onValueChange(next)
        if (next !== value && next.length === FULL_LENGTH[mask]) onComplete?.(next)
      }}
      className={cn('[&_input]:tracking-code [&_input]:tabular-nums', className)}
    />
  )
}
