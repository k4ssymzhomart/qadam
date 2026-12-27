import { describe, expect, it, vi } from 'vitest'

// «Проверить сертификат» (P5-S21): only the shape of a code makes an address.
vi.mock('next/navigation', () => ({
  redirect: (to: string) => {
    throw new Error(`REDIRECT ${to}`)
  },
}))
const { goToCertificate } = await import('@/features/certificates/actions')

describe('goToCertificate', () => {
  it.each([
    'QDM-7F3K-9A2M',
    ' qdm-7f3k-9a2m ',
    '7F3K9A2M',
    'qdm 7f3k 9a2m',
    '/verify/QDM-7F3K-9A2M?next=https://evil.test', // whatever stands around it stays behind
  ])('opens the page of «%s» and nothing else', async (code) => {
    await expect(goToCertificate({ code })).rejects.toThrow(/^REDIRECT \/verify\/QDM-7F3K-9A2M$/)
  })

  it.each([
    '',
    'QDM-7F3K',
    '../admin',
    'https://evil.test',
    'QDM-7F3K-9A2U', // no U in a code
    42,
    undefined,
  ])('says under the field that %j is no code', async (code) => {
    expect(await goToCertificate({ code })).toMatchObject({ ok: false, error: { field: 'code' } })
  })

  it('takes no input at all for a wrong code', async () => {
    for (const input of [undefined, null, 'QDM-7F3K-9A2M', { code: ['QDM-7F3K-9A2M'] }])
      expect(await goToCertificate(input)).toMatchObject({ ok: false })
  })
})
