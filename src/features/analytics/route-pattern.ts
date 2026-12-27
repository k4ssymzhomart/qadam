// Which page an error belongs to: its pattern (`/projects/[id]`), never the address. An address holds ids, slugs, codes of
// certificates and tokens of coupons, and nothing of that may stand in an event (docs/01 §12.1). Used in the browser and
// again on the server, because anybody can call the action that takes the answer.

/** Every page of the app (docs/03 §3.2). A new page belongs here, `route-pattern.test.ts` says which one is missing. */
const PAGES = [
  '/',
  '/explore',
  '/explore/initiatives/[id]',
  '/explore/works/[id]',
  '/go/[slug]',
  '/coupon/[token]',
  '/privacy',
  '/terms',
  '/verify',
  '/verify/[code]',
  '/login',
  '/signup',
  '/onboarding',
  '/home',
  '/volunteer',
  '/volunteer/new',
  '/volunteer/[id]',
  '/projects',
  '/projects/new',
  '/projects/[id]',
  '/projects/[id]/edit',
  '/teams/[id]',
  '/hackathons',
  '/hackathons/[id]',
  '/me',
  '/me/certificates',
  '/me/coupon',
  '/me/qr',
  '/me/settings',
  '/notifications',
  '/scan',
  '/search',
  '/teacher',
  '/teacher/hackathons',
  '/teacher/initiatives',
  '/teacher/initiatives/new',
  '/teacher/initiatives/[id]',
  '/teacher/reviews',
  '/teacher/reviews/[workId]',
  '/teacher/school',
  '/committee',
  '/committee/shortlist',
  '/committee/students/[id]',
  '/admin',
  '/admin/campaigns',
  '/admin/campaigns/[slug]',
  '/admin/campaigns/[slug]/screen',
  '/admin/invites',
  '/admin/partners',
  '/admin/schools',
  '/dev', // of the pages for developers no more than this: they come and go, and production has none
]

const wordsOf = (address: string) =>
  address
    .replace(/[?#][^]*/, '')
    .split('/')
    .filter(Boolean)

type Step = Map<string, Step>
const tree: Step = new Map()
for (const page of PAGES) {
  let step = tree
  for (const word of wordsOf(page)) {
    const next: Step = step.get(word) ?? new Map()
    step.set(word, next)
    step = next
  }
}

/**
 * `/projects/8d7e…/edit` → `/projects/[id]/edit`; a pattern stays as it is. From the first word on that no page has, the
 * answer ends in `*`, so nothing but the words above can come out.
 */
export function routePattern(address: string): string {
  let step = tree
  let pattern = ''
  for (const word of wordsOf(address)) {
    const known = step.has(word) ? word : [...step.keys()].find((name) => name.startsWith('['))
    if (known === undefined) return `${pattern}/*`
    pattern += `/${known}`
    step = step.get(known)!
  }
  return pattern || '/'
}

/** `/(app)/(student)/projects/[id]/(work)/page` → `/projects/[id]`: how Next names the file that failed. */
export function filePattern(file: string): string {
  const words = file
    .replace(/\/(page|route)$/, '')
    .split('/')
    .filter((word) => word && !/^(\(\w[^)]*\)|@.*)$/.test(word)) // groups and slots are no part of the address
    .map((word) => (/^([\w-]+|\[+[\w.]+\]+)$/.test(word) ? word : '*'))
  return `/${words.join('/')}`.slice(0, 120)
}
