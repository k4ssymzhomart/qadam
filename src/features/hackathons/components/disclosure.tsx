import type { ReactNode } from 'react'
import { Glyph } from '@/components/ui/glyph'
import { cn } from '@/lib/cn'

type DisclosureProps = {
  summary: ReactNode
  children: ReactNode
  className?: string
  'data-testid'?: string
}

/** A long text that opens on a tap: a native `<details>`, so the keyboard, «find in page» and no JavaScript just work. */
export function Disclosure({ summary, children, className, ...rest }: DisclosureProps) {
  return (
    <details className={cn('group/details', className)} {...rest}>
      <summary className="flex min-h-11 cursor-pointer list-none items-center justify-between gap-3 rounded-check [&::-webkit-details-marker]:hidden">
        {summary}
        <Glyph
          name="chevron-down"
          size={20}
          className="shrink-0 text-muted transition-transform duration-(--dur-fast) ease-standard group-open/details:rotate-180"
        />
      </summary>
      <div className="pt-2">{children}</div>
    </details>
  )
}
