import { describe, expect, it, vi } from 'vitest'
import manifest from '@/app/manifest'
import robots from '@/app/robots'
import sitemap from '@/app/sitemap'

describe('PWA manifest, robots and sitemap (P1-S5, P1-S7)', () => {
  it('serves the manifest of docs/03 §11.1', () => {
    const m = manifest()
    expect(m).toMatchObject({
      name: 'Qadam',
      short_name: 'Qadam',
      start_url: '/',
      display: 'standalone',
      background_color: '#5B52FF',
      theme_color: '#FFFFFF',
    })
    expect(m.icons?.map((i) => [i.src, i.purpose])).toEqual([
      ['/icons/icon-192.png', 'any'],
      ['/icons/icon-512.png', 'any'],
      ['/icons/icon-maskable-512.png', 'maskable'],
    ])
    expect(m.shortcuts?.map((s) => [s.url, s.icons?.[0]?.src])).toEqual([
      ['/me/qr', '/icons/icon-192.png'],
      ['/scan', '/icons/icon-192.png'],
    ])
  })

  it('disallows exactly the docs/03 §18.6 list and points to the sitemap', () => {
    vi.stubEnv('NEXT_PUBLIC_SITE_URL', 'https://qadam.vercel.app')
    const r = robots()
    const rules = Array.isArray(r.rules) ? r.rules[0] : r.rules
    expect(rules?.disallow).toEqual([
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
    ])
    expect(rules?.allow).toBe('/')
    expect(r.sitemap).toBe('https://qadam.vercel.app/sitemap.xml')
    vi.unstubAllEnvs()
  })

  it('lists the three indexable pages only', () => {
    vi.stubEnv('NEXT_PUBLIC_SITE_URL', 'https://qadam.vercel.app')
    expect(sitemap().map((e) => e.url)).toEqual([
      'https://qadam.vercel.app',
      'https://qadam.vercel.app/privacy',
      'https://qadam.vercel.app/terms',
    ])
    vi.unstubAllEnvs()
  })
})
