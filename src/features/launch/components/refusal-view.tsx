'use client'
import { useEffect, useRef, type ReactNode } from 'react'
import { CouponStateView } from '@/components/launch/coupon-state'
import type { CouponStateName, Refusal } from '../types'

type RefusalViewProps = Refusal & {
  headingLevel?: 'h1' | 'h2'
  /** Whose account this is, and the way out of it. Not beside a refusal that has its own «Выйти». */
  account?: ReactNode
}

const SIGNS_OUT: readonly CouponStateName[] = ['duplicate', 'blocked']

/** Why there is no coupon, in the place of the form that has asked for it (docs/04 §4.5): it is read from its beginning. */
export function RefusalView({ state, values, headingLevel, account }: RefusalViewProps) {
  const box = useRef<HTMLDivElement>(null)
  useEffect(() => {
    window.scrollTo(0, 0)
    box.current?.focus({ preventScroll: true })
  }, [])
  return (
    <div
      ref={box}
      tabIndex={-1}
      className="@container flex w-full grow flex-col items-center gap-6 text-center focus:outline-hidden md:grow-0"
    >
      <CouponStateView state={state} values={values} headingLevel={headingLevel} />
      {!SIGNS_OUT.includes(state) && account}
    </div>
  )
}
