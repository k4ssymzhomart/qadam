import { fireEvent, screen } from '@testing-library/react'
import { useState } from 'react'
import { describe, expect, it, vi } from 'vitest'
import { CodeField, type CodeMask } from '@/components/ui/code-field'
import { renderWithIntl } from '../render'

function Field({ mask, onComplete, locked }: { mask: CodeMask; onComplete?: (v: string) => void; locked?: boolean }) {
  const [value, setValue] = useState('')
  return (
    <CodeField label="Код" mask={mask} value={value} onValueChange={setValue} onComplete={onComplete} locked={locked} />
  )
}
const input = () => screen.getByLabelText<HTMLInputElement>('Код')
const type = (value: string) => fireEvent.change(input(), { target: { value } })

describe('CodeField', () => {
  it('otp: digits only, completes once at six, one-time-code', () => {
    const onComplete = vi.fn()
    renderWithIntl(<Field mask="otp" onComplete={onComplete} />)
    expect(input().autocomplete).toBe('one-time-code')
    expect(input().inputMode).toBe('numeric')
    type('12 3a4')
    expect(input().value).toBe('1234')
    expect(onComplete).not.toHaveBeenCalled()
    type('123 456 7')
    expect(input().value).toBe('123456')
    expect(onComplete).toHaveBeenCalledExactlyOnceWith('123456')
  })
  it('school: upper case without spaces and without character swaps', () => {
    renderWithIntl(<Field mask="school" />)
    type(' bin om1 ')
    expect(input().value).toBe('BINOM1')
    expect(input().autocomplete).toBe('off')
    expect(input().getAttribute('autocapitalize')).toBe('characters')
    type('\u0412IN\u041e\u041c1') // В, О and М of a Russian or Kazakh keyboard
    expect(input().value).toBe('BINOM1')
    type('\u0416IN0M1')
    expect(input().value).toBe('\u0416IN0M1')
  })
  it('invite: keeps the KOM- prefix, adds the dash and does not swap O for 0', () => {
    renderWithIntl(<Field mask="invite" />)
    type('demo0001')
    expect(input().value).toBe('KOM-DEMO-0001')
    type('kom-demo-0001')
    expect(input().value).toBe('KOM-DEMO-0001')
    type('KOM-DEMO')
    expect(input().value).toBe('KOM-DEMO')
    type('')
    expect(input().value).toBe('')
  })
  it('invite: the prefix can be typed and deleted letter by letter', () => {
    renderWithIntl(<Field mask="invite" />)
    for (const [typed, shown] of [
      ['k', 'K'],
      ['ko', 'KO'],
      ['kom', 'KOM'],
      ['KOM-', 'KOM-'],
      ['KOM-D', 'KOM-D'],
      ['KOM', 'KOM'],
    ] as const) {
      type(typed)
      expect(input().value).toBe(shown)
    }
  })
  it('locked: read-only', () => {
    renderWithIntl(<Field mask="school" locked />)
    expect(input().readOnly).toBe(true)
  })
})
