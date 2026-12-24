'use client'

import { cn } from '@/lib/cn'
import { TextField, type TextFieldProps } from './text-field'

/** P5 adds `certificate`, P6 `coupon` (docs/02 §5.5.3). */
export type CodeMask = 'otp' | 'school' | 'invite'

const PREFIX = 'KOM'

const FORMAT: Record<CodeMask, (raw: string) => string> = {
  otp: (raw) => raw.replace(/\D/g, '').slice(0, 6),
  // No O→0 or I→1 swaps in either code: the server compares them exactly as they were handed out.
  school: (raw) => raw.replace(/\s+/g, '').toUpperCase().slice(0, 6),
  invite: (raw) => {
    const chars = raw.toUpperCase().replace(/[^\p{L}\p{N}]+/gu, '')
    // The prefix itself, half typed or being deleted, stays as it is.
    if (PREFIX.startsWith(chars)) return chars === PREFIX && raw.trimEnd().endsWith('-') ? `${PREFIX}-` : chars
    const body = chars.startsWith(PREFIX) ? chars.slice(PREFIX.length) : chars
    return [PREFIX, body.slice(0, 4), body.slice(4, 8)].filter(Boolean).join('-')
  },
}
const FULL_LENGTH: Record<CodeMask, number> = { otp: 6, school: 6, invite: 13 }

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
      {...rest}
      size="xl"
      inputMode={otp ? 'numeric' : 'text'}
      autoComplete={otp ? 'one-time-code' : 'off'}
      pattern={otp ? '\\d{6}' : undefined}
      readOnly={locked}
      value={value}
      onChange={(e) => {
        const next = FORMAT[mask](e.target.value)
        onValueChange(next)
        if (next !== value && next.length === FULL_LENGTH[mask]) onComplete?.(next)
      }}
      className={cn('[&_input]:tracking-code [&_input]:tabular-nums', className)}
    />
  )
}
