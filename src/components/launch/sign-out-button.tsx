'use client'
import type { ReactNode } from 'react'
import { Button } from '@/components/ui/button'
import { signOut } from '@/features/auth/actions'
import { leave } from '@/features/auth/leave'
import { useRun } from '@/lib/use-run'

type SignOutButtonProps = {
  /** The campaign: its page is where the next person on this phone begins */
  slug: string
  onWhite?: boolean
  children: ReactNode
}

/** «Не ты? Выйти» on violet, or `onWhite`. Signing out takes the coupon off this phone; it stays with the account. */
export function SignOutButton({ slug, onWhite = false, children }: SignOutButtonProps) {
  const [pending, run] = useRun()
  return (
    <Button
      variant="ghost"
      tone={onWhite ? undefined : 'onViolet'}
      loading={pending}
      onClick={() =>
        run(async () => {
          await signOut()
          await leave(`/go/${slug}`)
        })
      }
      data-testid="coupon-sign-out"
    >
      {children}
    </Button>
  )
}
