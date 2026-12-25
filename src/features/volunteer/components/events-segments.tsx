'use client'
import { useRouter } from 'next/navigation'
import { useTranslations } from 'next-intl'
import { SegmentedControl } from '@/components/ui/segmented-control'

type Segment = 'initiatives' | 'hackathons'

/** «Волонтёрство · Хакатоны»: the two halves of the teacher's «События» (docs/02 §7.34). */
export function EventsSegments({ value, panelId }: { value: Segment; panelId: string }) {
  const t = useTranslations('nav')
  const tStaff = useTranslations('teacher.initiatives')
  const router = useRouter()
  return (
    <SegmentedControl
      semantics="tabs"
      aria-label={t('events')}
      options={[
        { value: 'initiatives', label: t('volunteer'), testId: 'teacher-events-initiatives' },
        { value: 'hackathons', label: tStaff('hackathons'), testId: 'teacher-events-hackathons' },
      ]}
      value={value}
      onChange={(segment) => router.push(`/teacher/${segment}`)}
      panelId={panelId}
      className="md:w-90 md:shrink-0 lg:bg-white"
    />
  )
}
