// The links of a work (US-WORK-02): https only. The label and the kind always come from the address itself, on every read
// too: what a row says about its link was written by somebody.
import { WORK_LINKS_MAX } from '@/config/limits'
import type { WorkLink, WorkLinkKind } from './types'

const VIDEO = ['youtube.com', 'youtu.be', 'vimeo.com', 'rutube.ru']
const REPO = ['github.com', 'gitlab.com', 'bitbucket.org', 'codeberg.org']
const URL_MAX = 2000

/** `m.youtube.com` is YouTube, `notyoutube.com` is not. */
const isOn = (host: string, sites: readonly string[]) => sites.some((s) => host === s || host.endsWith(`.${s}`))
const kindOf = (host: string): WorkLinkKind => (isOn(host, VIDEO) ? 'video' : isOn(host, REPO) ? 'repo' : 'other')

/** null for everything that is not an https address of a site */
export function parseWorkLink(input: string): WorkLink | null {
  if (input.length > 2 * URL_MAX) return null // before the pattern, whose time grows with the square of the length
  const text = input.replace(/^[\s\p{Cf}]+|[\s\p{Cf}]+$/gu, '')
  if (!/^https:\/\/[^/]/i.test(text) || text.length > URL_MAX || !URL.canParse(text)) return null
  const url = new URL(text)
  // Everybody who sees the work sees the link, so a pasted `https://user:token@github.com` loses the token.
  url.username = ''
  url.password = ''
  const host = url.hostname.replace(/\.$/, '')
  if (!host.includes('.') || url.href.length > 3 * URL_MAX) return null
  return { url: url.href, label: host.replace(/^www\./, ''), kind: kindOf(host) }
}

/** `works.links` as the database returns it */
export function readWorkLinks(json: unknown): WorkLink[] {
  if (!Array.isArray(json)) return []
  return json
    .map((row: unknown) => {
      const url = typeof row === 'object' && row !== null && 'url' in row ? row.url : null
      return typeof url === 'string' ? parseWorkLink(url) : null
    })
    .filter((link) => link !== null)
    .slice(0, WORK_LINKS_MAX)
}

export function addWorkLink(
  links: WorkLink[],
  input: string,
): { ok: true; links: WorkLink[] } | { ok: false; reason: 'https' | 'max' | 'duplicate' } {
  if (links.length >= WORK_LINKS_MAX) return { ok: false, reason: 'max' }
  const link = parseWorkLink(input)
  if (!link) return { ok: false, reason: 'https' }
  if (links.some((l) => l.url === link.url)) return { ok: false, reason: 'duplicate' }
  return { ok: true, links: [...links, link] }
}
