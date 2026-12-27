import { globSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { filePattern, routePattern } from '@/features/analytics/route-pattern'

const ID = '8d7e4a52-0c5e-4a55-9a53-3f1f2a6c9b01'

describe('the page an error belongs to (P7 §5.10)', () => {
  it.each([
    ['/', '/'],
    ['', '/'],
    ['/me/settings', '/me/settings'],
    ['/projects/new', '/projects/new'],
    [`/projects/${ID}`, '/projects/[id]'],
    [`/projects/${ID}/edit`, '/projects/[id]/edit'],
    [`/teacher/reviews/${ID}`, '/teacher/reviews/[workId]'],
    ['/verify/QDM-7F3K-9P2X', '/verify/[code]'],
    ['/coupon/9f2c1e7ab0', '/coupon/[token]'],
    ['/go/launch', '/go/[slug]'],
    ['/admin/campaigns/launch/screen', '/admin/campaigns/[slug]/screen'],
  ])('%s is %s', (address, pattern) => {
    expect(routePattern(address)).toBe(pattern)
    expect(routePattern(pattern)).toBe(pattern) // the server asks again
  })

  it.each([
    ['/wp-admin/setup.php', '/*'],
    ['/Аружан-Сейткали', '/*'],
    [`/projects/${ID}/files/passport.pdf`, '/projects/[id]/*'],
    ['/me/aruzhan@example.kz', '/me/*'],
    ['/verify/QDM-7F3K-9P2X?next=/me#secret', '/verify/[code]'],
    ['/dev/ui/art', '/dev/*'],
    ['not an address', '/*'],
    ['//evil.example/me', '/*'],
    ['/constructor/__proto__', '/*'],
  ])('of %s nothing but words of the list is left: %s', (address, pattern) => {
    expect(routePattern(address)).toBe(pattern)
    expect(routePattern(pattern)).toBe(pattern)
  })

  it('every page of the app is in the list', () => {
    const pages = globSync('src/app/**/page.tsx').map((file) => filePattern(file.replace(/^src\/app|\.tsx$/g, '')))
    expect(pages.length).toBeGreaterThan(30)
    expect(
      pages.filter((page) => !page.startsWith('/dev/') && routePattern(page) !== page),
      'add these pages to PAGES in src/features/analytics/route-pattern.ts, or their errors are counted under «*»',
    ).toEqual([])
  })
})

describe('the file that Next names', () => {
  it.each([
    ['/(app)/(student)/projects/[id]/(work)/page', '/projects/[id]'],
    ['/projects/[id]', '/projects/[id]'],
    ['/(public)/page', '/'],
    ['/page', '/'],
    ['/api/certificates/[id]/pdf/route', '/api/certificates/[id]/pdf'],
    ['/api/cron/tick/route', '/api/cron/tick'],
    ['/(app)/@panel/me/page', '/me'],
    ['/docs/[...path]/page', '/docs/[...path]'],
    ['/shop/[[...path]]/page', '/shop/[[...path]]'],
    ['/proxy', '/proxy'],
    ['', '/'],
  ])('%s is %s', (file, pattern) => expect(filePattern(file)).toBe(pattern))

  it('keeps to 120 characters and lets no odd word through', () => {
    expect(filePattern(`/${'long/'.repeat(60)}page`)).toHaveLength(120)
    expect(filePattern('/verify/QDM 7F3K?token=x/page')).toBe('/verify/*')
  })
})
