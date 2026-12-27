import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { getLocale, getTranslations } from 'next-intl/server'
import { z } from 'zod'
import { NoAccess } from '@/components/shell/no-access-screen'
import { brand } from '@/config/brand'
import { defaultGrantExpiry } from '@/features/admin/grant-expiry'
import { AttendanceBoard } from '@/features/attendance/components/attendance-board'
import { NotCurator } from '@/features/attendance/components/not-curator'
import { getAttendanceBoard } from '@/features/attendance/queries'
import { getInitiativeCertificates } from '@/features/certificates/awards'
import { InitiativeFormScreen } from '@/features/volunteer/components/initiative-form-screen'
import { ProposalPage } from '@/features/volunteer/components/proposal-page'
import { RefreshOnReturn } from '@/features/volunteer/components/refresh-on-return'
import { getInitiativeForm, getProposal, getSchoolStudents } from '@/features/volunteer/queries'
import type { Locale } from '@/i18n/locales'
import { requireOnboarded, staffGate } from '@/lib/auth/viewer'
import { formatDate, formatTime } from '@/lib/dates'

type Props = PageProps<'/teacher/initiatives/[id]'>

/**
 * The same words for every action, whether it waits for an answer or its list is being marked: a name in the tab would stay
 * in the browser's history (P3-S24).
 */
export async function generateMetadata({ searchParams }: Props): Promise<Metadata> {
  const edit = (await searchParams).mode === 'edit'
  const title = edit ? (await getTranslations('volunteer.form'))('editTitle') : (await getTranslations('nav'))('events')
  return { title: `${title} · ${brand.name}` }
}

/**
 * /teacher/initiatives/[id] (docs/02 §7.20): who signed up and who came; before that, a student's proposal and its two
 * answers. `?mode=edit` is the form of the action.
 */
export default async function InitiativePage({ params, searchParams }: Props) {
  const viewer = await requireOnboarded({ roleHint: 'teacher' })
  const gate = staffGate(viewer)
  if (gate) return <NoAccess viewer={viewer} reason={gate} />
  const [{ id }, { mode }, locale] = await Promise.all([params, searchParams, getLocale() as Promise<Locale>])
  if (!z.uuid().safeParse(id).success) notFound()
  // Not mine to edit, or not any more: somebody was quicker while the form was open. The page says how things stand
  if (mode === 'edit' && (await getInitiativeForm(id, viewer, 'edit')))
    return <InitiativeFormScreen viewer={viewer} locale={locale} purpose="edit" id={id} />

  const view = await getAttendanceBoard(id, viewer, locale)
  if (!view) notFound()
  // Nobody has a place yet: the staff of the school decides whether there will be a list (US-VOL-08)
  if (view.status === 'pending_approval' || view.status === 'draft') {
    const proposal = await getProposal(id, viewer, locale)
    if (proposal)
      return (
        <>
          <ProposalPage proposal={proposal} />
          <RefreshOnReturn />
        </>
      )
  }
  if (view.notCurator) return <NotCurator action={view} />

  const until = defaultGrantExpiry({ scope: 'initiative', endsAt: view.endsAt })
  return (
    <AttendanceBoard
      key={id}
      data={view}
      grants={view.grants}
      // for «Добавить без записи» and «Назначить координатора», which only an open action has
      students={view.status === 'published' ? await getSchoolStudents(viewer, locale) : []}
      untilLabel={until && `${formatDate(until, locale)}, ${formatTime(until, locale)}`}
      certificates={
        view.mode === 'curator' && view.certificatesIssued > 0
          ? await getInitiativeCertificates(viewer, id, locale)
          : undefined
      }
    />
  )
}
