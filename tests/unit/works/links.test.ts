import { describe, expect, it } from 'vitest'
import { addWorkLink, parseWorkLink, readWorkLinks } from '@/features/works/links'
import type { WorkLink } from '@/features/works/types'

const ten = Array.from({ length: 10 }, (_, i) => parseWorkLink(`https://example.org/${i}`)!)

describe('parseWorkLink', () => {
  it.each([
    ['https://youtu.be/x', 'video', 'youtu.be'],
    ['https://www.youtube.com/watch?v=dQw4w9WgXcQ', 'video', 'youtube.com'],
    ['https://m.youtube.com/watch?v=1', 'video', 'm.youtube.com'],
    ['https://vimeo.com/1', 'video', 'vimeo.com'],
    ['https://rutube.ru/video/1/', 'video', 'rutube.ru'],
    ['https://github.com/a/b', 'repo', 'github.com'],
    ['https://gist.github.com/a/1', 'repo', 'gist.github.com'],
    ['https://gitlab.com/a/b', 'repo', 'gitlab.com'],
    ['https://bitbucket.org/a/b', 'repo', 'bitbucket.org'],
    ['https://codeberg.org/a/b', 'repo', 'codeberg.org'],
    ['https://example.org', 'other', 'example.org'],
    ['https://a.github.io/', 'other', 'a.github.io'],
  ])('%s is %s with the label %s', (url, kind, label) => {
    expect(parseWorkLink(url)).toMatchObject({ kind, label })
  })

  it.each([
    'http://example.org',
    'javascript:alert(1)',
    'ftp://example.org/a',
    'data:text/html,x',
    'youtube.com/watch',
    'www.youtube.com',
    '//example.org',
    'https://',
    'https:///x',
    'https://youtube',
    'https://https://youtu.be/x',
    'Смотри https://youtu.be/x',
    '',
    '   ',
  ])('refuses «%s»', (input) => {
    expect(parseWorkLink(input)).toBeNull()
  })

  it('refuses an address longer than any real one', () => {
    expect(parseWorkLink(`https://example.org/${'a'.repeat(3000)}`)).toBeNull()
  })

  it('gives up on a long text at once', () => {
    const start = performance.now()
    expect(parseWorkLink(`a${' '.repeat(200_000)}b`)).toBeNull()
    expect(parseWorkLink(`a${'\u200D'.repeat(200_000)}b`)).toBeNull()
    expect(performance.now() - start).toBeLessThan(500)
  })

  it('does not mind spaces around the address or a capital scheme', () => {
    expect(parseWorkLink('  https://youtu.be/x \n')?.url).toBe('https://youtu.be/x')
    expect(parseWorkLink('\u00A0https://youtu.be/x\u200B')?.url).toBe('https://youtu.be/x')
    expect(parseWorkLink('HTTPS://YouTu.be/AbC')).toEqual({
      url: 'https://youtu.be/AbC',
      label: 'youtu.be',
      kind: 'video',
    })
  })

  it('is not taken in by a look-alike', () => {
    expect(parseWorkLink('https://notyoutube.com/x')).toMatchObject({ kind: 'other', label: 'notyoutube.com' })
    expect(parseWorkLink('https://youtube.com.example.org/x')).toMatchObject({
      kind: 'other',
      label: 'youtube.com.example.org',
    })
    // Cyrillic «о» in the name: the label shows what the address really is
    expect(parseWorkLink('https://yоutube.com/x')).toMatchObject({
      kind: 'other',
      label: expect.stringMatching(/^xn--/),
    })
    expect(parseWorkLink('https://пример.рф/страница')).toMatchObject({ label: 'xn--e1afmkfd.xn--p1ai' })
  })

  it('never keeps a user name or a password: everybody who may see the work could read them', () => {
    expect(parseWorkLink('https://aru:token@github.com/a/b')).toEqual({
      url: 'https://github.com/a/b',
      label: 'github.com',
      kind: 'repo',
    })
    expect(parseWorkLink('https://youtube.com@example.org/x')).toMatchObject({ kind: 'other', label: 'example.org' })
  })

  it('names the domain without the port and the trailing dot', () => {
    expect(parseWorkLink('https://example.org:8443/x')).toMatchObject({
      url: 'https://example.org:8443/x',
      label: 'example.org',
    })
    expect(parseWorkLink('https://youtube.com./x')).toMatchObject({ kind: 'video', label: 'youtube.com' })
  })

  it('keeps an address with Cyrillic letters usable', () => {
    expect(parseWorkLink('https://ru.wikipedia.org/wiki/Есиль')?.url).toBe(
      'https://ru.wikipedia.org/wiki/%D0%95%D1%81%D0%B8%D0%BB%D1%8C',
    )
  })
})

describe('readWorkLinks', () => {
  it('works the label and the kind out of the address, whatever the row says', () => {
    expect(readWorkLinks([{ url: 'https://evil.example', label: 'YouTube', kind: 'video' }])).toEqual([
      { url: 'https://evil.example/', label: 'evil.example', kind: 'other' },
    ])
  })

  it('drops what is not a link', () => {
    const rows = [
      { url: 'http://example.org' },
      { url: 'javascript:alert(1)' },
      { url: 7 },
      { label: 'x' },
      null,
      'https://youtu.be/x',
      { url: 'https://youtu.be/x' },
    ]
    expect(readWorkLinks(rows).map((l) => l.url)).toEqual(['https://youtu.be/x'])
  })

  it('reads anything that is not a list as no links', () => {
    for (const json of [null, undefined, {}, '[]', 3]) expect(readWorkLinks(json)).toEqual([])
  })

  it('stops at ten', () => {
    expect(readWorkLinks([...ten, { url: 'https://example.org/11' }])).toHaveLength(10)
  })
})

describe('addWorkLink', () => {
  const links: WorkLink[] = [parseWorkLink('https://youtu.be/x')!]

  it('adds a link to the end', () => {
    const result = addWorkLink(links, 'https://github.com/a/b')
    expect(result.ok && result.links.map((l) => l.kind)).toEqual(['video', 'repo'])
    expect(links).toHaveLength(1)
  })

  it('says why not', () => {
    expect(addWorkLink(links, 'http://example.org')).toEqual({ ok: false, reason: 'https' })
    expect(addWorkLink(links, ' https://YOUTU.be/x ')).toEqual({ ok: false, reason: 'duplicate' })
    expect(addWorkLink(ten, 'https://example.org/11')).toEqual({ ok: false, reason: 'max' })
  })
})
