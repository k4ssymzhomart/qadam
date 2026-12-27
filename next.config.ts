import type { NextConfig } from 'next'
import createNextIntlPlugin from 'next-intl/plugin'

// P1 §5.6 item 5, docs/03 §18.6 and §18.9. Order matters: for the same header a later entry overrides an earlier one
// (bundled Next docs, "Header Overriding Behavior").
const privateHeaders = [
  { key: 'Referrer-Policy', value: 'no-referrer' },
  { key: 'Cache-Control', value: 'private, no-store' },
]

const nextConfig: NextConfig = {
  images: { unoptimized: true },
  // The PDF routes read their fonts from the disk while they run, which the build cannot see (docs/03 §14.4).
  outputFileTracingIncludes: {
    '/api/export/**': ['./assets/fonts/*.pdf.ttf', './assets/pdf/**'],
    '/api/certificates/**': ['./assets/fonts/*.pdf.ttf', './assets/pdf/**'],
  },
  async rewrites() {
    return [{ source: '/offline', destination: '/offline.html' }]
  },
  async headers() {
    return [
      {
        // (a) every route
        source: '/:path*',
        headers: [
          { key: 'X-Content-Type-Options', value: 'nosniff' },
          { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
          { key: 'Permissions-Policy', value: 'camera=(self), microphone=(), geolocation=()' },
          { key: 'Content-Security-Policy', value: "frame-ancestors 'none'; base-uri 'self'; object-src 'none'" },
        ],
      },
      {
        // (b) noindex everywhere except `/`, `/privacy` and `/terms` (`/` never matches `.+`)
        source: '/:path((?!privacy$|terms$).+)',
        headers: [{ key: 'X-Robots-Tag', value: 'noindex, nofollow' }],
      },
      // (c) pages that render tokens or personal data
      { source: '/coupon/:token*', headers: privateHeaders },
      { source: '/me', headers: privateHeaders },
      { source: '/me/:path*', headers: privateHeaders },
      {
        // (d) the service worker always revalidates (docs/03 §11.3)
        source: '/sw.js',
        headers: [
          { key: 'Content-Type', value: 'application/javascript; charset=utf-8' },
          { key: 'Cache-Control', value: 'no-cache, no-store, must-revalidate' },
        ],
      },
      {
        // (e) the reader of codes stands under its version and never changes: a second shift at the buffet does not load it again
        source: '/vendor/:path*',
        headers: [{ key: 'Cache-Control', value: 'public, max-age=31536000, immutable' }],
      },
    ]
  },
}

export default createNextIntlPlugin()(nextConfig)
