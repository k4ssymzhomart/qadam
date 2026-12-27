import type { ReactNode } from 'react'
import { cn } from '@/lib/cn'

type MasterDetailProps = {
  filters?: ReactNode
  children: ReactNode
  /** While it is there, the filters make room for it below 1440 px: the page needs another way to them then. */
  preview?: ReactNode
  /** Layout only */
  className?: string
}

/** Desktop tables (docs/02 §6.8): sticky filter column 280 from 1200 px · fluid results · preview 420.
 * Below 1440 px either the filters or the preview stand beside the results: with the 88 px rail, all three do not fit.
 * Below 1200 px only the list renders; details open as full pages. */
export function MasterDetail({ filters, children, preview, className }: MasterDetailProps) {
  return (
    <div className={cn('lg:flex lg:items-start lg:gap-6 lg:px-page-lg lg:py-12', className)}>
      {filters && (
        <aside className={cn('hidden lg:sticky lg:top-6 lg:block lg:w-70 lg:shrink-0', preview && 'lg:max-xl:hidden')}>
          {filters}
        </aside>
      )}
      <div className="min-w-0 flex-1">{children}</div>
      {preview && <aside className="hidden lg:sticky lg:top-6 lg:block lg:w-105 lg:shrink-0">{preview}</aside>}
    </div>
  )
}
