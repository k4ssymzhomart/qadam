import { useTranslations } from 'next-intl'
import { Avatar } from '@/components/ui/avatar'
import type { OrganiserLine as Organiser } from '@/features/volunteer/types'
import { cn } from '@/lib/cn'

type OrganiserLineProps = { organiser: Organiser; className?: string }

/** Who organises an action, one muted line. A student who proposed it is never named (P3-S8, N9). */
export function OrganiserLine({ organiser, className }: OrganiserLineProps) {
  const t = useTranslations('volunteer')
  if (organiser.kind === 'none') return null
  const text =
    organiser.kind === 'school'
      ? t('organiserSchool', { school: organiser.name })
      : organiser.kind === 'person'
        ? organiser.name
        : organiser.curator
          ? t('proposedBy', { name: organiser.curator })
          : t('proposedByStudent')
  return (
    <p className={cn('flex min-w-0 items-center gap-2 text-small text-muted', className)}>
      {organiser.kind === 'person' && <Avatar name={organiser.name} size={24} decorative />}
      <span className="min-w-0 wrap-break-word">{text}</span>
    </p>
  )
}
