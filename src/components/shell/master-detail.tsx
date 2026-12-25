import type { ReactNode } from 'react'

type MasterDetailProps = { filters?: ReactNode; children: ReactNode; preview?: ReactNode }

/** Desktop tables (docs/02 §6.8): sticky filter column 280 from 1200 px · fluid results · preview 420 from 1440 px
 * (with the 88 px rail, 280 + 640 + 420 does not fit below 1440; a wide DataTable scrolls inside its own column).
 * Below 1200 px only the list renders; details open as full pages. */
export function MasterDetail({ filters, children, preview }: MasterDetailProps) {
  return (
    <div className="lg:flex lg:items-start lg:gap-6 lg:px-page-lg lg:py-12">
      {filters && <aside className="hidden lg:sticky lg:top-6 lg:block lg:w-70 lg:shrink-0">{filters}</aside>}
      <div className="min-w-0 flex-1">{children}</div>
      {preview && <aside className="hidden xl:sticky xl:top-6 xl:block xl:w-105 xl:shrink-0">{preview}</aside>}
    </div>
  )
}
