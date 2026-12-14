import type { ReactNode } from 'react'
import { RepsPattern } from '@/components/ui/reps-pattern'

// Shared frame for /dev/ui sections (dev only; hard-coded copy allowed in src/app/dev/**).
export function GallerySection({ id, title, children }: { id: string; title: string; children: ReactNode }) {
  return (
    <section
      data-testid={`gallery-${id}`}
      aria-labelledby={`gallery-${id}-title`}
      className="flex flex-col gap-4 border-b border-line py-8"
    >
      <h2 id={`gallery-${id}-title`} className="text-heading">
        {title}
      </h2>
      {children}
    </section>
  )
}

export function OnViolet({ children, className = '' }: { children: ReactNode; className?: string }) {
  return (
    <div
      data-surface="violet"
      className={`relative isolate overflow-hidden rounded-card bg-violet p-6 text-white ${className}`}
    >
      <RepsPattern scale="sm" />
      {children}
    </div>
  )
}

export function Row({ label, children }: { label?: string; children: ReactNode }) {
  return (
    <div className="flex flex-col gap-2">
      {label && <p className="text-small-strong text-muted">{label}</p>}
      <div className="flex flex-wrap items-center gap-3">{children}</div>
    </div>
  )
}
