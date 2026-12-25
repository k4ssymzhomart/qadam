'use client'
import type { ComponentProps } from 'react'
import { RouteError } from '@/components/shell/route-error'

// Render errors below the root layout that no error.tsx inside a shell caught (P1 §6.6).
export default function ErrorPage(props: ComponentProps<typeof RouteError>) {
  return (
    <main id="main">
      <RouteError {...props} />
    </main>
  )
}
