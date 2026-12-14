import type { NextConfig } from 'next'
import createNextIntlPlugin from 'next-intl/plugin'

// docs/03 §10.2: the plugin finds src/i18n/request.ts. Headers and rewrites: P1 §5.6 item 5.
const nextConfig: NextConfig = {
  images: { unoptimized: true },
}

export default createNextIntlPlugin()(nextConfig)
