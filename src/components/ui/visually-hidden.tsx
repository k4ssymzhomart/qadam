import type { ComponentPropsWithoutRef } from 'react'
import { cn } from '@/lib/cn'

/** Text for assistive technology only (docs/02 §5.1.6). */
export function VisuallyHidden({ className, ...rest }: ComponentPropsWithoutRef<'span'>) {
  return <span className={cn('sr-only', className)} {...rest} />
}
