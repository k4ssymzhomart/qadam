import type { ReactNode } from 'react'
import { RepsPattern } from '@/components/ui/reps-pattern'

type LaunchMomentProps = {
  /** `AppHeader variant="focused" tone="violet"` */
  header?: ReactNode
  /** `CouponCard`, `CouponStateView`, «Готовим купон…» */
  children: ReactNode
  'data-testid'?: string
}

/** The violet page of a coupon (docs/02 §7.25): the surface of `MomentLayout`, without its picture and title. */
export function LaunchMoment({ header, children, ...rest }: LaunchMomentProps) {
  return (
    <div
      data-surface="violet"
      className="relative isolate flex min-h-dvh flex-col overflow-hidden bg-violet text-white"
      {...rest}
    >
      <RepsPattern scale="md" quiet="bottom" className="lg:hidden" />
      <RepsPattern scale="lg" quiet="bottom" className="hidden lg:block" />
      {header}
      <div className="mx-auto flex w-full max-w-column flex-1 flex-col items-center px-page pt-2 pb-[calc(2rem+var(--safe-bottom))] max-[389px]:px-page-sm md:justify-center md:py-8">
        {children}
      </div>
    </div>
  )
}
