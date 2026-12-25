import { useTranslations } from 'next-intl'
import { EventCard } from '@/components/volunteer/event-card'
import { cn } from '@/lib/cn'
import { cardDateLabel, cardHoursLabel, type CardWords } from '../card-date'
import type { FormOrganiser, FormValues } from '../form-values'
import { organiserLine } from '../organiser-line'

type FormPreviewProps = {
  values: FormValues
  registered: number
  organiser: FormOrganiser
  words: CardWords
  className?: string
}

/** «Так увидят ученики»: the card of the feed while the form is filled in. An empty field shows its label. */
export function FormPreview({ values, registered, organiser, words, className }: FormPreviewProps) {
  const t = useTranslations('volunteer.form')
  return (
    <section aria-label={t('preview')} className={className} data-testid="initiative-form-preview">
      {/* From 1200 px the card is white, as on the mist pages where students meet it */}
      <div className={cn('flex flex-col gap-3', 'lg:sticky lg:top-20 lg:rounded-sheet lg:bg-mist lg:p-6')}>
        <h2 className="text-heading">{t('preview')}</h2>
        <EventCard
          variant="preview"
          viewer="none"
          initiative={{
            id: 'preview',
            href: '#',
            title: values.title.trim() || t('title'),
            category: values.category ?? 'media', // the megaphone, until one is chosen
            format: values.format,
            dateLabel: cardDateLabel(words, values.date, values.startTime) ?? t('date'),
            day: '',
            month: '',
            timeLabel: values.startTime,
            isToday: false,
            hoursLabel: cardHoursLabel(words, values.durationHours),
            capacity: values.capacity,
            taken: registered,
            waitlistEnabled: values.waitlistEnabled,
            organiser: organiserLine({ ...organiser, organizedBySchool: values.organizedBySchool }),
            gradeMin: values.gradeMin,
            gradeMax: values.gradeMax,
          }}
        />
      </div>
    </section>
  )
}
