import { fireEvent, screen } from '@testing-library/react'
import { useState } from 'react'
import { describe, expect, it, vi } from 'vitest'
import { CodeField } from '@/components/ui/code-field'
import { formatBackupCode } from '@/features/launch/backup-code'
import { readScan } from '@/features/launch/scan-contract'
import { renderWithIntl } from '../render'

describe('formatBackupCode (docs/02 §5.5.3)', () => {
  it.each([
    ['as the database keeps it', '7K2F9QX3', '7K2F-9QX3'],
    ['as the card shows it', '7K2F-9QX3', '7K2F-9QX3'],
    ['small letters', '7k2f9qx3', '7K2F-9QX3'],
    ['spaces around and inside', ' 7K2F 9QX3 ', '7K2F-9QX3'],
    ['the long dash of a phone keyboard', '7K2F\u20139QX3', '7K2F-9QX3'],
    ['O for a zero, I and L for a one', 'oOiI-lL00', '0011-1100'],
    ['letters of a Russian keyboard', '7\u041a2F-9Q\u04253', '7K2F-9QX3'],
    ['small letters of a Russian keyboard', '7\u043a2f-9q\u04453', '7K2F-9QX3'],
    ['\u041e and the Kazakh \u0406', '\u041e\u0406', '01'],
    ['U and letters without a Latin twin', '7uU\u0416\u0444K!', '7K'],
    ['more than a code', '7K2F9QX3ZZZZ', '7K2F-9QX3'],
    ['a code in a sentence', '\u041a\u043e\u0434 \u043a\u0443\u043f\u043e\u043d\u0430: 7K2F-9QX3.', '7K2F-9QX3'],
    ['a code behind a word of four letters', 'Code: 7K2F-9QX3', '7K2F-9QX3'],
    ['a code behind words that have a dash too', 'Qadam-code, auto-return: 7K2F-9QX3', '7K2F-9QX3'],
    ['the link of a coupon, which holds no such code', 'https://qadam.example/coupon/AbCdEfGhIjKlMnOpQrSt_-', ''],
    ['the same without https', 'qadam.example/coupon/AbCdEfGhIjKlMnOpQrSt_-', ''],
    ['the poster', 'https://qadam.example/go/binom', ''],
    ['a slash in the place of the dash', '7K2F/9QX3', '7K2F-9QX3'],
    ['nothing', '', ''],
  ])('%s', (_, typed, shown) => expect(formatBackupCode(typed)).toBe(shown))

  it('does not choke on a page of text', () => {
    expect(formatBackupCode('\u0444 '.repeat(200_000))).toBe('')
    expect(formatBackupCode('A'.repeat(1_000_000))).toBe('AAAA-AAAA')
  })

  it('what the field shows is what the scanner asks for', () => {
    expect(readScan(formatBackupCode('7K2F-9QXO'))).toEqual({ value: '7K2F9QX0' })
    expect(readScan(formatBackupCode('7\u041a2F-9Q\u04253'))).toEqual({ value: '7K2F9QX3' })
    expect(readScan(formatBackupCode('7K2F-9QX'))).toEqual({ screen: 'unknown' })
  })
})

describe('CodeField mask="coupon"', () => {
  function Field({ onComplete }: { onComplete?: (value: string) => void }) {
    const [value, setValue] = useState('')
    return <CodeField label="Код" mask="coupon" value={value} onValueChange={setValue} onComplete={onComplete} />
  }
  const input = () => screen.getByLabelText<HTMLInputElement>('Код')
  /** What the browser does before React hears of it: the text is changed, and the caret `|` stands behind the change. */
  function edit(text: string, inputType = 'insertText') {
    const at = text.indexOf('|')
    const target = { value: text.replace('|', ''), selectionStart: at, selectionEnd: at }
    fireEvent.input(input(), { target, inputType })
  }
  const shown = () => `${input().value.slice(0, input().selectionStart!)}|${input().value.slice(input().selectionEnd!)}`

  it('is a field for a code and no word of a dictionary', () => {
    renderWithIntl(<Field />)
    expect(input().placeholder).toBe('XXXX-XXXX')
    expect(input().getAttribute('autocapitalize')).toBe('characters')
    expect(input().autocomplete).toBe('off')
    expect(input().getAttribute('spellcheck')).toBe('false')
    expect(input().inputMode).toBe('text')
    // It would cut off what is pasted before the mask can find the code in it
    expect(input().hasAttribute('maxlength')).toBe(false)
  })

  it('puts the dash behind four characters while one types, and takes it away again', () => {
    const onComplete = vi.fn()
    renderWithIntl(<Field onComplete={onComplete} />)
    input().focus()
    for (const [typed, seen] of [
      ['7|', '7|'],
      ['7k|', '7K|'],
      ['7K2|', '7K2|'],
      ['7K2f|', '7K2F|'],
      ['7K2F-|', '7K2F|'], // the dash comes by itself
      ['7K2F9|', '7K2F-9|'],
      ['7K2F-|', '7K2F|'], // one back
      ['7K2F9|', '7K2F-9|'],
      ['7K2F-9q|', '7K2F-9Q|'],
      ['7K2F-9Qu|', '7K2F-9Q|'], // no code has a U
      ['7K2F-9Q\u0445|', '7K2F-9QX|'],
      ['7K2F-9QXo|', '7K2F-9QX0|'],
      ['7K2F-9QX04|', '7K2F-9QX0|'], // it is full
    ] as const) {
      edit(typed)
      expect(shown()).toBe(seen)
    }
    expect(onComplete).toHaveBeenCalledExactlyOnceWith('7K2F-9QX0')
  })

  it('keeps the caret where one corrects a mistake', () => {
    renderWithIntl(<Field />)
    input().focus()
    edit('7K2F9QX3|')
    edit('7K|F-9QX3', 'deleteContentBackward')
    expect(shown()).toBe('7K|F9-QX3')
    edit('7K2|F9-QX3')
    expect(shown()).toBe('7K2|F-9QX3')
    edit('7K2F|9QX3', 'deleteContentBackward') // the dash is back at once, in front of it one goes on
    expect(shown()).toBe('7K2F|-9QX3')
    edit('7K2F|9QX3', 'deleteContentForward')
    expect(shown()).toBe('7K2F-|9QX3')
    edit('7Ka|2F-9QX3') // one more than there is room for: the last one goes
    expect(shown()).toBe('7KA|2-F9QX')
  })

  it('finds the code in what was pasted', () => {
    const onComplete = vi.fn()
    renderWithIntl(<Field onComplete={onComplete} />)
    input().focus()
    edit('Код купона: 7K2F-9QX3|', 'insertFromPaste')
    expect(shown()).toBe('7K2F-9QX3|')
    expect(onComplete).toHaveBeenCalledExactlyOnceWith('7K2F-9QX3')
  })
})
