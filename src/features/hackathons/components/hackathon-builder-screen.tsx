import { notFound } from 'next/navigation'
import type { Locale } from '@/i18n/locales'
import type { Viewer } from '@/lib/auth/viewer'
import { toAlmatyLocal } from '@/lib/dates'
import { getHackathonForm } from '../queries'
import { hackathonIdSchema } from '../schemas'
import { hackathonHref, TEACHER_HACKATHONS } from '../view'
import { HackathonBuilder } from './hackathon-builder'

type HackathonBuilderScreenProps = {
  viewer: Viewer
  locale: Locale
  /** null: a new one */
  id: string | null
}

/** `/teacher/hackathons?new=1` and `?edit=<id>`. The page has checked who is asking. */
export async function HackathonBuilderScreen({ viewer, locale, id }: HackathonBuilderScreenProps) {
  const known = id === null || hackathonIdSchema.safeParse({ id }).success
  const form = known ? await getHackathonForm(viewer, id, locale) : null
  if (!form) notFound()
  return (
    <HackathonBuilder
      key={id ?? 'new'}
      start={form.values}
      status={form.status}
      partners={form.partners}
      locked={form.locked}
      now={toAlmatyLocal(new Date())}
      exit={id === null ? TEACHER_HACKATHONS : hackathonHref(id)}
    />
  )
}
