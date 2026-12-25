'use client'
import { useTranslations } from 'next-intl'
import { useCallback } from 'react'
import { brand } from '@/config/brand'

/** Copy for a key known only at run time: the `error.key` of an action. `{brand}` is always there. */
export function useMessage(): (key: string, values?: Record<string, string>) => string {
  const t = useTranslations() as unknown as (key: string, values: Record<string, string>) => string
  return useCallback((key, values) => t(key, { brand: brand.name, ...values }), [t])
}
