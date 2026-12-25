// What the form of an action needs besides its values: the words and names of the live preview.
import 'server-only'
import type { Locale } from '@/i18n/locales'
import type { Viewer } from '@/lib/auth/viewer'
import { formatCardDateTime, formatNumber, formatShortDate, formatWeekdayShort } from '@/lib/dates'
import { createClient } from '@/lib/supabase/server'
import type { CardWords } from './card-date'
import type { FormOrganiser } from './form-values'

/** Taken from the formatter of the cards, so the preview says a date as the feed will. */
export function cardWords(locale: Locale): CardWords {
  const at = (month: number, day: number) => Date.UTC(2026, month, day, 5) // 10:00 in Almaty
  const monthOf = (month: number) => formatShortDate(at(month, 14), locale).replace('14', '').trim()
  const sample = at(11, 14)
  return {
    weekdays: Array.from({ length: 7 }, (_, i) => formatWeekdayShort(at(10, 1 + i), locale)), // 1 November is a Sunday
    months: Array.from({ length: 12 }, (_, month) => monthOf(month)),
    pattern: formatCardDateTime(sample, locale)
      .replace('10:00', '{t}')
      .replace('14', '{d}')
      .replace(monthOf(11), '{m}')
      .replace(formatWeekdayShort(sample, locale), '{w}'),
    decimal: formatNumber(1.5, locale).replace(/\d/g, ''),
  }
}

/** Who the card names: for a new action the viewer, as `private.compute_organizer_label` writes it. */
export async function getFormOrganiser(viewer: Viewer, locale: Locale, id: string | null): Promise<FormOrganiser> {
  const supabase = await createClient()
  const names = 'name_ru, name_kk, name_en'
  const failed = (error: { code: string } | null) => {
    if (error) throw new Error(`form organiser: ${error.code}`)
  }
  if (id) {
    const { data, error } = await supabase
      .from('initiatives')
      .select(`proposed_by_student, curator_label, organizer_label, schools(${names})`)
      .eq('id', id)
      .single()
    failed(error)
    return {
      schoolName: data!.schools && (data!.schools[`name_${locale}`] ?? data!.schools.name_ru),
      proposedByStudent: data!.proposed_by_student,
      curatorLabel: data!.curator_label,
      organizerLabel: data!.organizer_label,
    }
  }
  const { data, error } = await supabase
    .from('profiles')
    .select(`staff_title, schools(${names})`)
    .eq('id', viewer.id)
    .single()
  failed(error)
  return {
    schoolName: data!.schools && (data!.schools[`name_${locale}`] ?? data!.schools.name_ru),
    proposedByStudent: false,
    curatorLabel: null,
    organizerLabel: [viewer.displayName, data!.staff_title].filter(Boolean).join(', '),
  }
}
