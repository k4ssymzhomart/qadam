'use client'
import { useRouter } from 'next/navigation'
import { useTranslations } from 'next-intl'
import { startTransition, useEffect, useOptimistic } from 'react'
import { SegmentedControl } from '@/components/ui/segmented-control'
import { cn } from '@/lib/cn'

type Segment = 'initiatives' | 'hackathons'

// Each half is a page of its own, so the pressed tab leaves with the old one. The new one gives the keyboard its tab.
let pressed: Segment | null = null

/**
 * «Волонтёрство · Хакатоны»: the two halves of the teacher's «События» (docs/02 §7.34). The control answers at once; the
 * old list stays, dimmed, until the server has something of the other page.
 */
export function EventsSegments({ value, panelId }: { value: Segment; panelId: string }) {
  const t = useTranslations('nav')
  const tStaff = useTranslations('teacher.initiatives')
  const router = useRouter()
  const [shown, show] = useOptimistic(value)

  useEffect(() => {
    if (pressed === value) document.getElementById(`${panelId}-tab-${value}`)?.focus({ preventScroll: true })
    pressed = null
  }, [panelId, value])

  return (
    <SegmentedControl
      semantics="tabs"
      aria-label={t('events')}
      options={[
        { value: 'initiatives', label: t('volunteer'), testId: 'teacher-events-initiatives' },
        { value: 'hackathons', label: tStaff('hackathons'), testId: 'teacher-events-hackathons' },
      ]}
      value={shown}
      onChange={(segment) => {
        const half = segment as Segment
        pressed = half === value ? null : half
        startTransition(() => {
          show(half)
          router.push(`/teacher/${half}`)
        })
      }}
      panelId={panelId}
      // The list is the page's own: the panel that follows the row with this control
      className={cn('md:w-90 md:shrink-0 lg:bg-white', shown !== value && '[:has(>&)+[role=tabpanel]]:opacity-60')}
    />
  )
}
