import type { Metadata } from 'next'
import { brand } from '@/config/brand'

/**
 * The tab and the preview of a shared link name the public item and the product, and nothing else (P4 §6): no author, no
 * picture, no words about the site. The robots stay those of the root, `noindex`.
 */
export const publicMetadata = (title: string): Metadata => ({
  title: `${title} · ${brand.name}`,
  description: null,
  openGraph: { title, siteName: brand.name },
})
