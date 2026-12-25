import { useTranslations } from 'next-intl'
import type { ComponentPropsWithoutRef, ReactNode } from 'react'
import { AppHeader } from '@/components/shell/app-header'

/** The mist page of the desktop, as wide as docs/02 §2.10 lets a feed be. Below 1200 px its blocks pad themselves. */
export const FeedPage = ({ children, ...rest }: Omit<ComponentPropsWithoutRef<'div'>, 'className'>) => (
  <div className="lg:min-h-dvh lg:bg-mist lg:px-page-lg" {...rest}>
    <div className="lg:mx-auto lg:max-w-app">{children}</div>
  </div>
)

/** The root bar and the title of `/volunteer`. The title row is its own: here «+» stays beside it on phones too. */
export function FeedHeader({ action }: { action?: ReactNode }) {
  const title = useTranslations('nav')('volunteer')
  return (
    <>
      <AppHeader variant="root" title={title} hideTitle />
      <div className="flex min-h-15 flex-wrap items-center justify-between gap-x-4 gap-y-2 px-page pt-2 pb-2 max-[359px]:px-page-sm md:pt-8 lg:px-0 lg:pt-10">
        <h1 className="min-w-0 text-title wrap-break-word hyphens-auto lg:text-title-xl">{title}</h1>
        {action}
      </div>
    </>
  )
}
