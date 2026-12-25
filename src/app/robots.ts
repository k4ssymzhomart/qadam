// docs/03 §18.6 (R16): disallow only signed-in app routes; public noindex pages stay crawlable so crawlers read noindex.
import type { MetadataRoute } from 'next'
import { getSiteUrl } from '@/lib/site-url'

export const DISALLOWED = [
  '/home',
  '/volunteer',
  '/projects',
  '/teams',
  '/hackathons',
  '/me',
  '/notifications',
  '/search',
  '/scan',
  '/onboarding',
  '/teacher',
  '/committee',
  '/admin',
  '/api/',
]

export default function robots(): MetadataRoute.Robots {
  return {
    rules: { userAgent: '*', allow: '/', disallow: DISALLOWED },
    sitemap: `${getSiteUrl()}/sitemap.xml`,
  }
}
