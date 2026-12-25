// docs/03 §18.6: only the three indexable pages.
import type { MetadataRoute } from 'next'
import { getSiteUrl } from '@/lib/site-url'

export default function sitemap(): MetadataRoute.Sitemap {
  const origin = getSiteUrl()
  return ['/', '/privacy', '/terms'].map((path) => ({ url: `${origin}${path === '/' ? '' : path}` || origin }))
}
