import { describe, expect, it } from 'vitest'
import { formatCertificateCode, normalizeCertificateCode } from '@/features/certificates/code'

const CODE = 'QDM-7F3K-9X2M'
/** The same code from a Russian or Kazakh keyboard */
const cyrillic = CODE.replace(/[MKX]/g, (c) => ({ M: '\u041c', K: '\u041a', X: '\u0425' })[c]!)
const pasted = [
  `https://example.kz/verify/${CODE}`,
  `https://example.kz/verify/${CODE}?next=https://evil.example#top`,
  'example.kz/verify/qdm7f3k9x2m',
  `Грамота ${CODE} от 19.12.2026, проверьте`,
]

describe('normalizeCertificateCode', () => {
  // What `private.normalize_certificate_code` answers as well
  it.each([
    ['qdm 7f3k-9x2m', CODE],
    ['QDM7F3K9X2M', CODE],
    ['7F3K9X2M', CODE],
    ['7f3k-9x2m', CODE],
    [CODE, CODE],
    ['Q D M 7F3K 9X2M', CODE],
    ['  QDM – 7F3K – 9X2M.\n', CODE], // out of a letter, with its dashes and its full stop
    ['№ QDM-7F3K-9X2M', CODE],
    ['QDM-O0I1-L2MN', 'QDM-0011-12MN'], // O is a zero, I and L are a one
    ['oooo iiii', 'QDM-0000-1111'],
    ['QDM-QDM7-F3K9', 'QDM-QDM7-F3K9'], // a code may begin like the prefix
    ['QDMQDM7F3K9', 'QDM-QDM7-F3K9'],
  ])('%j → %s', (typed, code) => expect(normalizeCertificateCode(typed)).toBe(code))

  it.each([
    '',
    '   ',
    'QDM',
    'QDM-7F3K-9X2', // one short
    'QDM-7F3K-9X2M5', // one too many
    'QDM-7F3K-9X2M-1',
    'QDM-7F3K-9X2U', // no code has a U
    'UUUUUUUU',
    'ABC-7F3K-9X2M',
    'QDM-7F3K-9X2Ж',
    'не помню код',
    '../../admin',
    'https://example.kz/verify',
    'https://example.kz/verify/QDM-7F3K-9X2M5',
  ])('%j is no code', (typed) => expect(normalizeCertificateCode(typed)).toBeNull())

  it('does not take a half-typed code for a whole one', () => {
    // It has eight letters and digits too: the database would read QDM-QDM7-F3K9.
    for (const typed of ['QDM-7F3K-9', 'QDM 7F3K 9', 'qdm-7f3k9']) expect(normalizeCertificateCode(typed)).toBeNull()
  })

  it('reads the letters of a Russian or Kazakh keyboard that look Latin', () => {
    expect(cyrillic).not.toBe(CODE)
    expect(normalizeCertificateCode(cyrillic)).toBe(CODE)
    expect(normalizeCertificateCode(cyrillic.toLowerCase())).toBe(CODE)
    expect(normalizeCertificateCode('\u0406\u041e\u0410\u0412\u0415\u041d\u0420\u0421')).toBe('QDM-10AB-EHPC')
  })

  it('takes the code out of a link or a sentence, and nothing else', () => {
    for (const text of pasted) expect(normalizeCertificateCode(text)).toBe(CODE)
  })
})

describe('formatCertificateCode', () => {
  it('grows letter by letter, with or without the prefix', () => {
    const typing = (text: string) => {
      let shown = ''
      return [...text].map((letter) => (shown = formatCertificateCode(shown + letter)))
    }
    const body = ['QDM-7', 'QDM-7F', 'QDM-7F3', 'QDM-7F3K', 'QDM-7F3K-9', 'QDM-7F3K-9X', 'QDM-7F3K-9X2', CODE]
    expect(typing('qdm7f3k9x2m')).toEqual(['Q', 'QD', 'QDM', ...body])
    expect(typing('7f3k9x2m')).toEqual(body)
    expect(typing('q3')).toEqual(['Q', 'QDM-Q3']) // a code that begins like the prefix
    expect(typing('qdmqdm7f3k9').at(-1)).toBe('QDM-QDM7-F3K9')
    expect(typing('qdm-7f3k-9x2m')).toEqual([
      'Q',
      'QD',
      'QDM',
      'QDM-',
      ...body.slice(0, 4),
      'QDM-7F3K', // the dash was there already
      ...body.slice(4),
    ])
  })

  it('stops at eight characters and takes no letter that a code cannot have', () => {
    expect(formatCertificateCode(`${CODE}5`)).toBe(CODE)
    expect(formatCertificateCode('QDM-7U')).toBe('QDM-7')
    expect(formatCertificateCode('QDM-ж7ё')).toBe('QDM-7')
    expect(formatCertificateCode('QDM-OIL')).toBe('QDM-011')
    expect(formatCertificateCode('')).toBe('')
    expect(formatCertificateCode('--')).toBe('')
  })

  it('finds the code in a pasted link or sentence', () => {
    for (const text of [...pasted, cyrillic, `QDM-7${CODE}`, `${CODE}${CODE}`])
      expect(formatCertificateCode(text)).toBe(CODE)
    expect(formatCertificateCode('Код грамоты: QDM-7F3K-9X')).toBe('QDM-7F3K-9X')
  })

  it('has a prefix that nobody can break, and that can be deleted when nothing stands after it', () => {
    for (const typed of ['QD-7F3K', 'QM-7F3K', 'DM-7F3K', '-7F3K', 'QDM7F3K', '5QDM-7F3K'])
      expect(formatCertificateCode(typed)).toBe('QDM-7F3K')
    for (const left of ['QDM-', 'QDM', 'QD', 'Q', '']) expect(formatCertificateCode(left)).toBe(left)
  })

  it('leaves what it has written as it is, and a whole code is one for the server', () => {
    for (const text of ['QDM-7F3K', 'QDM-7F3K-9X', CODE, 'QDM-QDM7-F3K9', 'QDM-0000-1111'])
      expect(formatCertificateCode(text)).toBe(text)
    for (const text of pasted) expect(normalizeCertificateCode(formatCertificateCode(text))).toBe(CODE)
  })
})
