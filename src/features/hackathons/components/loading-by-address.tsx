'use client'
import { useSearchParams } from 'next/navigation'
import type { ReactNode } from 'react'

type ByAddressProps = { list: ReactNode; create: ReactNode; edit: ReactNode }

/** What /teacher/hackathons is going to show: the list, or the builder behind `?new=1` and `?edit=<id>`. */
export function ByAddress({ list, create, edit }: ByAddressProps) {
  const params = useSearchParams()
  if (params.has('edit')) return edit
  return params.has('new') ? create : list
}
