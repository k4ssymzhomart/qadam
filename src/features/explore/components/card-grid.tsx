import type { ReactNode } from 'react'

/** The cards of the showcase: one column on a phone, three from 1200 px; all cards of a row are equally tall. */
export const CardGrid = ({ children }: { children: ReactNode }) => (
  <ul data-surface="white" className="grid gap-3 md:grid-cols-2 lg:grid-cols-3 lg:gap-6 [&>li>article]:h-full">
    {children}
  </ul>
)
