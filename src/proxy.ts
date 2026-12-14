// src/proxy.ts — docs/03 §5.12. Next 16 proxy (formerly middleware): Node.js runtime, constant matcher.
import type { NextRequest } from 'next/server'
import { updateSession } from '@/lib/supabase/proxy'

export async function proxy(request: NextRequest) {
  return updateSession(request)
}

export const config = {
  matcher: [
    '/((?!_next/static|_next/image|favicon.ico|sw.js|manifest.webmanifest|robots.txt|sitemap.xml|offline.html|icons/|art/|brand/|vendor/|api/telegram/webhook|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico|wasm|ttf|woff2?)$).*)',
  ],
}
