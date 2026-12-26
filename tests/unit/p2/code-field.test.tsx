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
/** What the browser does before React hears of it: the text is changed, and the caret `|` stands behind the change. */
function edit(text: string, inputType = 'insertText') {
  const at = text.indexOf('|')
  const target = { value: text.replace('|', ''), selectionStart: at, selectionEnd: at }
  fireEvent.input(input(), { target, inputType })
}
const shown = () => `${input().value.slice(0, input().selectionStart!)}|${input().value.slice(input().selectionEnd!)}`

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
  it('certificate: whatever way a code is written, it reads QDM-XXXX-XXXX', () => {
    const onComplete = vi.fn()
    renderWithIntl(<Field mask="certificate" onComplete={onComplete} />)
    expect(input().placeholder).toBe('QDM-XXXX-XXXX')
    for (const typed of [
      'qdm 7f3k-9x2m',
      'QDM7F3K9X2M',
      '7f3k9x2m',
      'https://example.test/verify/QDM-7F3K-9X2M?from=qr',
      '7F3K-9X2M-AAAA',
    ]) {
      type('')
      type(typed)
      expect(input().value).toBe('QDM-7F3K-9X2M')
    }
    expect(onComplete).toHaveBeenCalledTimes(5)
    expect(onComplete).toHaveBeenLastCalledWith('QDM-7F3K-9X2M')
    // I, L → 1, O → 0; no code has a U; В, К and М of a Russian or Kazakh keyboard
    type('oilu-\u0412\u041a\u041c')
    expect(input().value).toBe('QDM-011B-KM')
  })
  it('certificate: typed letter by letter, and deleted again', () => {
    renderWithIntl(<Field mask="certificate" />)
    input().focus()
    for (const [typed, seen] of [
      ['q|', 'Q|'],
      ['Qd|', 'QD|'],
      ['QDm|', 'QDM|'],
      ['QDM7|', 'QDM-7|'],
      ['QDM-7f3k|', 'QDM-7F3K|'],
      ['QDM-7F3K9|', 'QDM-7F3K-9|'],
      ['QDM-7F3K-|', 'QDM-7F3K|'],
      ['QDM-7F3|', 'QDM-7F3|'],
      ['QDM-|', 'QDM-|'],
      ['QDM|', 'QDM|'],
      ['Q|', 'Q|'],
      ['|', '|'],
      ['7|', 'QDM-7|'], // the prefix comes by itself
    ] as const) {
      edit(typed)
      expect(shown()).toBe(seen)
    }
  })
  it('locked: read-only', () => {
    renderWithIntl(<Field mask="school" locked />)
    expect(input().readOnly).toBe(true)
  })
})

describe('the caret of CodeField', () => {
  const start = (mask: CodeMask, value: string) => {
    renderWithIntl(<Field mask={mask} />)
    type(value)
    input().focus()
  }

  it('stays behind the character that was typed into the middle', () => {
    start('certificate', 'QDM-7F3K-9X2M')
    edit('QDM-7Fa|3K-9X2M')
    expect(shown()).toBe('QDM-7FA|3-K9X2')
    edit('QDM-7FAb|3-K9X2')
    expect(shown()).toBe('QDM-7FAB|-3K9X')
    edit('QDM-7FABc|-3K9X') // over the dash
    expect(shown()).toBe('QDM-7FAB-C|3K9')
    edit('QDM-7FAB-C!|3K9') // no part of a code
    expect(shown()).toBe('QDM-7FAB-C|3K9')
  })

  it('stays where something was deleted, and gets past a dash that comes back', () => {
    start('certificate', 'QDM-7F3K-9X2M')
    edit('QDM-7F3K|9X2M', 'deleteContentBackward')
    expect(shown()).toBe('QDM-7F3K|-9X2M')
    edit('QDM-7F3|-9X2M', 'deleteContentBackward')
    expect(shown()).toBe('QDM-7F3|9-X2M')
    edit('QDM-7F3|-X2M', 'deleteContentForward')
    expect(shown()).toBe('QDM-7F3|X-2M')
    type('QDM-7F3K-9X2M')
    edit('QDM-7F3K|9X2M', 'deleteContentForward')
    expect(shown()).toBe('QDM-7F3K-|9X2M')
  })

  it.each([
    ['certificate', 'QDM-7F3K-9X2M'],
    ['invite', 'KOM-DEMO-0001'],
  ] as const)(
    '%s: nothing can be typed into the prefix or deleted from it while a code stands behind it',
    (mask, code) => {
      start(mask, code)
      const [p, r, e] = code
      const rest = code.slice(3)
      for (const [text, seen, how] of [
        [`${p}${r}A|${e}${rest}`, `${p}${r}${e}-|${rest.slice(1)}`, 'insertText'],
        [`A|${code}`, `${p}${r}${e}-|${rest.slice(1)}`, 'insertText'],
        [`${p}${r}${e}|${rest.slice(1)}`, `${p}${r}${e}|${rest}`, 'deleteContentBackward'],
        [`${p}${r}|${rest}`, `${p}${r}|${e}${rest}`, 'deleteContentBackward'],
        [`${p}|${e}${rest}`, `${p}|${r}${e}${rest}`, 'deleteContentBackward'],
        [`|${r}${e}${rest}`, `|${code}`, 'deleteContentBackward'],
        [`|${r}${e}${rest}`, `${p}|${r}${e}${rest}`, 'deleteContentForward'],
        [`|${rest.slice(1)}`, `|${code}`, 'deleteByCut'],
      ] as const) {
        edit(text, how)
        expect(shown()).toBe(seen)
      }
      // Everything at once is another matter.
      edit('|', 'deleteContentBackward')
      expect(shown()).toBe('|')
    },
  )

  it('is left to the browser when nothing was rewritten, and to whoever has the focus', () => {
    start('otp', '1234')
    const move = vi.spyOn(input(), 'setSelectionRange')
    edit('125|34')
    expect(shown()).toBe('125|34')
    input().blur()
    type('12 34 5') // a password manager
    expect(input().value).toBe('12345')
    expect(move).not.toHaveBeenCalled()
  })

  it('stays in the middle of the other codes too', () => {
    start('school', 'BINOM1')
    edit('BI n|OM1')
    expect(shown()).toBe('BIN|OM1')
  })
})
