// Certificates as the staff of the school see them (P7 §6): with the legal name, and with what this person may do with each.
// RLS gives the staff all of their school, the holder their own and nobody else any; the mark is never selected.
import 'server-only'
import { getTranslations } from 'next-intl/server'
import type { Locale } from '@/i18n/locales'
import type { Viewer } from '@/lib/auth/viewer'
import { formatDateWithYear, formatShortDateTime } from '@/lib/dates'
import { createClient } from '@/lib/supabase/server'
import type { StaffCertificate } from './staff-types'
import type { CertificateKind } from './types'

const AWARDS = 10
/** What PostgREST returns at most in one answer (`max_rows`) */
const LIST = 1000
/** `reissue_certificate` takes a correction for a week, from the admin at any time. */
const CORRECTIONS = 7 * 86_400_000
/** As much of a name as a certificate holds */
const NAME = 120

const COLUMNS =
  'code, kind, status, title, hours, recipient_id, recipient_name, issued_by, issued_at, revoke_reason, initiative_id, signup_id, recipient:profiles!certificates_recipient_id_fkey(profile_private!profile_private_user_id_fkey(full_name))'
type Row = {
  code: string
  kind: CertificateKind
  status: 'issued' | 'revoked'
  title: string
  hours: number | null
  recipient_id: string | null
  recipient_name: string
  issued_by: string | null
  issued_at: string
  revoke_reason: string | null
  initiative_id: string | null
  signup_id: string | null
  recipient: { profile_private: { full_name: string | null } | null } | null
}
type Booked = { user_id: string; initiative_id: string | null; hours: number }

const check = (scope: string, error: { code: string } | null) => {
  if (error) throw new Error(`certificates.${scope}: ${error.code}`)
}

/** Another certificate has taken the place of this one (`reissue_certificate`), so it never comes back. */
export const isReplaced = (row: Pick<Row, 'revoke_reason'>): boolean =>
  row.revoke_reason?.startsWith('reissued:') ?? false

/** What the account of this person holds for this action: the confirmation and every correction after it */
const sumOf = (ledger: Booked[], { recipient_id, initiative_id }: Row) =>
  ledger
    .filter((entry) => entry.user_id === recipient_id && entry.initiative_id === initiative_id)
    .reduce((sum, { hours }) => Math.round((sum + hours) * 10) / 10, 0)

/** What `issue_certificate` would print today; null for a person whom this viewer cannot read any more */
const nameOf = ({ recipient }: Row): string | null => recipient?.profile_private?.full_name?.slice(0, NAME) ?? null

function toItem(row: Row, ledger: Booked[], viewer: Viewer, locale: Locale, now: Date): StaffCertificate {
  const issued = row.status === 'issued'
  const manager = viewer.isAdmin || viewer.isSchoolAdmin
  const until = Date.parse(row.issued_at) + CORRECTIONS
  // Without a holder there is nobody to give a corrected one to, or to give it back to; a replaced one has its successor
  const open = row.recipient_id !== null && !isReplaced(row)
  const reissue = open && (viewer.isAdmin || (viewer.isSchoolAdmin && now.getTime() < until))
  const aboutHours = row.kind === 'volunteer_hours' || row.kind === 'participation'
  // Without its row in the list a correction changes the certificate alone.
  const bookedHours = !aboutHours ? null : row.signup_id ? sumOf(ledger, row) : (row.hours ?? 0)
  const name = nameOf(row)
  const nameChanged = name !== null && name !== row.recipient_name
  return {
    code: row.code,
    kind: row.kind,
    title: row.title,
    student: row.recipient_name,
    nameChanged,
    nameNow: nameChanged ? name : null,
    issuedOn: formatDateWithYear(row.issued_at, locale),
    revoked: !issued,
    replaced: !issued && isReplaced(row),
    hours: row.hours,
    bookedHours,
    can: {
      revoke: issued && (manager || (viewer.isStaff && row.issued_by === viewer.id)),
      reissue,
      // Where the hours were corrected after the revocation, the old paper would say something untrue again (P7 G9)
      reinstate: !issued && open && manager && (bookedHours === null || bookedHours === (row.hours ?? 0)),
    },
    correctUntil: reissue && !viewer.isAdmin ? formatShortDateTime(until, locale) : null,
  }
}

/** «Выданные вами награды»: the last ten, those of a hackathon that this person has finished among them */
export async function getMyAwards(viewer: Viewer, locale: Locale, now: Date = new Date()): Promise<StaffCertificate[]> {
  if (!viewer.isStaff && !viewer.isAdmin) return []
  const supabase = await createClient()
  const { data, error } = await supabase
    .from('certificates')
    .select(COLUMNS)
    .eq('kind', 'award')
    .eq('issued_by', viewer.id)
    .order('issued_at', { ascending: false })
    .order('id')
    .limit(AWARDS)
  check('mine', error)
  const t = await getTranslations({ locale, namespace: 'certificates.staff' })
  // An account that is deleted takes the name with it; `prepare_account_deletion` leaves a dash in its place.
  const named = (row: Row): Row => (row.recipient_id ? row : { ...row, recipient_name: t('accountDeleted') })
  return data!.map((row) => toItem(named(row), [], viewer, locale, now))
}

/** «Грамоты» in the sheet of a student of the school, newest first, the revoked ones too */
export async function getStudentCertificates(
  viewer: Viewer,
  studentId: string,
  locale: Locale,
  now: Date = new Date(),
): Promise<StaffCertificate[]> {
  if (!viewer.isStaff && !viewer.isAdmin) return []
  const supabase = await createClient()
  const [certificates, ledger] = await Promise.all([
    supabase
      .from('certificates')
      .select(COLUMNS)
      .eq('recipient_id', studentId)
      .order('issued_at', { ascending: false })
      .order('id')
      .limit(LIST),
    supabase.from('hours_ledger').select('user_id, initiative_id, hours').eq('user_id', studentId).limit(LIST),
  ])
  check('student', certificates.error ?? ledger.error)
  return certificates.data!.map((row) => toItem(row, ledger.data!, viewer, locale, now))
}

/** The certificate of each confirmed row of an action, by the id of the sign-up: for the row menu on its list */
export async function getInitiativeCertificates(
  viewer: Viewer,
  initiativeId: string,
  locale: Locale,
  now: Date = new Date(),
): Promise<Record<string, StaffCertificate>> {
  if (!viewer.isStaff && !viewer.isAdmin) return {}
  const supabase = await createClient()
  const [certificates, ledger] = await Promise.all([
    // What was replaced has lost its sign-up to the new certificate, so there is one at most.
    supabase
      .from('certificates')
      .select(COLUMNS)
      .eq('initiative_id', initiativeId)
      .not('signup_id', 'is', null)
      .limit(LIST),
    supabase.from('hours_ledger').select('user_id, initiative_id, hours').eq('initiative_id', initiativeId).limit(LIST),
  ])
  check('initiative', certificates.error ?? ledger.error)
  return Object.fromEntries(
    certificates.data!.map((row) => [row.signup_id!, toItem(row, ledger.data!, viewer, locale, now)]),
  )
}
