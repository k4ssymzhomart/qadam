import { expect, type Locator, type Page } from '@playwright/test'

/** Same origin as playwright.config.ts (E2E_PORT, default 3000). */
export const BASE_URL = `http://localhost:${process.env.E2E_PORT ?? 3000}`

export const ROLES = ['student', 'teacher', 'school_admin', 'committee', 'admin'] as const
export type Role = (typeof ROLES)[number]

/** A sample path per tab (docs/02 §6.3) and the tab key it lights. */
export const SAMPLE: Record<Role, { path: string; active: string; tabs: string[]; extras: string[] }> = {
  student: {
    path: '/volunteer/1',
    active: 'volunteer',
    tabs: ['home', 'volunteer', 'projects', 'profile'],
    extras: [],
  },
  teacher: { path: '/teacher/reviews', active: 'reviews', tabs: ['inbox', 'events', 'reviews', 'profile'], extras: [] },
  school_admin: {
    path: '/teacher/initiatives/new',
    active: 'events',
    tabs: ['inbox', 'events', 'reviews', 'profile'],
    extras: ['school'],
  },
  committee: {
    path: '/committee/students/1',
    active: 'search',
    tabs: ['search', 'shortlist', 'verify', 'profile'],
    extras: [],
  },
  admin: {
    path: '/admin/campaigns',
    active: 'campaigns',
    tabs: ['overview', 'schools', 'campaigns', 'profile'],
    extras: ['partners', 'invites'],
  },
}

/**
 * Waits until React has hydrated the page: the frame (the root layout sets data-hydrated on <html>) and every part that
 * streams in behind a loading.tsx. Such a part can be seen a moment before its buttons work, and a slow machine lost the
 * first key press there.
 */
export async function hydrated(page: Page) {
  await expect(page.locator('html[data-hydrated]')).toHaveCount(1)
  await page.waitForFunction(
    () =>
      // A page that turns out to be «not found» leaves its empty holder (`S:`) in the document: only the placeholder counts
      !document.querySelector('template[id^="B:"]') &&
      // Not the hidden inputs React itself writes into a form that posts without scripts: it never takes them over
      Array.from(document.querySelectorAll('button, a[href], input:not([type="hidden"]), select, textarea')).every(
        (el) => Object.keys(el).some((key) => key.startsWith('__reactProps$')),
      ),
    undefined,
    { timeout: 15_000 },
  )
}

/** Every visible interactive element is ≥ 44 × 44 itself or through a ≥ 44 px ::before (P1 §6.4 hit area). */
export async function smallTargets(page: Page): Promise<string[]> {
  return page.evaluate(() => {
    const selector =
      'a[href], button, input:not([type="hidden"]), select, textarea, [role="button"], [role="tab"], [role="radio"], [role="switch"], summary'
    const out: string[] = []
    for (const el of Array.from(document.querySelectorAll<HTMLElement>(selector))) {
      const r = el.getBoundingClientRect()
      const style = getComputedStyle(el)
      if (
        r.width === 0 ||
        r.height === 0 ||
        style.visibility === 'hidden' ||
        el.closest('[aria-hidden="true"], [inert]')
      )
        continue
      if (el.matches('input[type="radio"], input[type="checkbox"]') && el.closest('label')) continue // the label is the target
      if (r.width < 2 && r.height < 2) continue // visually hidden until focused (SkipLink: 1 px, sub-pixel rects)
      if (Math.min(r.width, r.height) > 43.99) continue // WebKit measures 43.9999 px while a sheet slides in
      const before = getComputedStyle(el, '::before')
      const bw = parseFloat(before.width) || 0
      const bh = parseFloat(before.height) || 0
      if (before.content !== 'none' && bw >= 44 && bh >= 44) continue
      const after = getComputedStyle(el, '::after') // a card's title link covers the whole card (CARD_LINK)
      if (after.content !== 'none' && (parseFloat(after.width) || 0) >= 44 && (parseFloat(after.height) || 0) >= 44)
        continue
      const label =
        el.getAttribute('data-testid') ||
        el.getAttribute('aria-label') ||
        el.textContent?.trim().slice(0, 30) ||
        el.tagName
      out.push(`${label} (${Math.round(r.width)}×${Math.round(r.height)})`)
    }
    return out
  })
}

/** Horizontal overflow of the page and of pill-like controls (P1 §9.3 overflow.spec). */
export async function overflows(page: Page): Promise<string[]> {
  return page.evaluate(() => {
    const out: string[] = []
    if (document.documentElement.scrollWidth > window.innerWidth + 1)
      out.push(`page ${document.documentElement.scrollWidth} > ${window.innerWidth}`)
    const controls = document.querySelectorAll<HTMLElement>(
      'button, a[data-variant], [role="tab"], [role="radio"], [data-pill]',
    )
    for (const el of Array.from(controls)) {
      const r = el.getBoundingClientRect()
      if (r.width === 0 || el.closest('[aria-hidden="true"]')) continue
      if (el.scrollWidth > el.clientWidth + 1)
        out.push(
          `${el.getAttribute('data-testid') || el.textContent?.trim().slice(0, 30)} ${el.scrollWidth} > ${el.clientWidth}`,
        )
    }
    for (const label of Array.from(document.querySelectorAll<HTMLElement>('[data-testid="tab-label"]'))) {
      const lh = parseFloat(getComputedStyle(label).lineHeight) || 14
      if (label.getBoundingClientRect().height > lh * 1.5) out.push(`tab-label wraps: ${label.textContent}`)
    }
    return out
  })
}

/** Three lines or more in a column of a few letters: a row that should have wrapped (WCAG 1.4.4). */
export async function squeezed(page: Page): Promise<string[]> {
  return page.evaluate(() => {
    const out: string[] = []
    const texts = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT)
    while (texts.nextNode()) {
      const text = texts.currentNode.textContent!.trim()
      const el = texts.currentNode.parentElement!
      if (text.length < 6 || el.closest('script, style, .sr-only, [aria-hidden="true"], dialog:not([open])')) continue
      const range = document.createRange()
      range.selectNodeContents(texts.currentNode)
      const { width, height } = range.getBoundingClientRect()
      const { fontSize, lineHeight } = getComputedStyle(el)
      if (width > 0 && height > 2.5 * parseFloat(lineHeight) && width < 3 * parseFloat(fontSize))
        out.push(`squeezed: ${text.slice(0, 20)} (${Math.round(width)} px)`)
    }
    return out
  })
}

/** What a student has earned is celebrated over /me, once on a device (P7-S13). Only for somebody with a medal. */
export async function closeMedals(page: Page) {
  const moment = page.getByTestId('medal-celebration')
  await moment.getByRole('button').last().click()
  await expect(moment).toHaveCount(0)
}

/** Chooses a picture-like radio (its input is transparent) inside a sheet, once the sheet has stopped moving. */
export async function pick(radio: Locator) {
  await radio.scrollIntoViewIfNeeded()
  await radio.check({ force: true })
}
