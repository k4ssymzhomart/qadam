import { notFound } from 'next/navigation'
import { z } from 'zod'
import type { Locale } from '@/i18n/locales'
import type { Viewer } from '@/lib/auth/viewer'
import { toAlmatyLocal } from '@/lib/dates'
import { cardWords, getFormOrganiser } from '../form-queries'
import { NEW_ACTION } from '../form-values'
import { getCurators, getInitiativeForm, getPartners, getReturnReason, getSchoolStudents } from '../queries'
import { InitiativeForm } from './initiative-form'

type InitiativeFormScreenProps = {
  viewer: Viewer
  locale: Locale
  /** create: an empty form · repeat: the same action on a new day · edit: `id` itself */
  purpose: 'create' | 'repeat' | 'edit'
  id?: string
}

/**
 * The whole page around the form of an action: `/volunteer/new`, `/teacher/initiatives/new` and
 * `/teacher/initiatives/[id]?mode=edit`. The page has checked who is asking; an action this person may not use is not
 * found.
 */
export async function InitiativeFormScreen({ viewer, locale, purpose, id }: InitiativeFormScreenProps) {
  const stored =
    purpose !== 'create' && z.uuid().safeParse(id).success ? await getInitiativeForm(id!, viewer, purpose) : null
  if (purpose !== 'create' && !stored) notFound()

  const student = viewer.role === 'student'
  const edit = purpose === 'edit' && stored
  const [curators, students, partners, organiser, returnedReason] = await Promise.all([
    student ? getCurators(viewer) : [],
    student ? [] : getSchoolStudents(viewer, locale),
    student ? [] : getPartners(locale),
    getFormOrganiser(viewer, locale, edit ? stored.id : null),
    student && edit && stored.status === 'draft' ? getReturnReason(stored.id) : null,
  ])
  const list = student ? '/volunteer' : '/teacher/initiatives'
  const exit = edit ? `${list}/${stored.id}` : list
  return (
    <InitiativeForm
      key={`${purpose}:${stored?.id ?? ''}`}
      audience={student ? 'student' : 'staff'}
      id={edit ? stored.id : null}
      status={edit ? stored.status : null}
      registered={edit ? stored.registered : 0}
      start={stored?.values ?? NEW_ACTION}
      version={edit ? stored.version : undefined}
      today={toAlmatyLocal(new Date()).slice(0, 10)}
      exit={exit}
      saved={student && !edit ? '/volunteer?seg=mine' : exit}
      returnedReason={returnedReason}
      curators={curators}
      students={students}
      partners={partners}
      mayActAsSchool={viewer.isSchoolAdmin || viewer.isAdmin}
      organiser={organiser}
      words={cardWords(locale)}
    />
  )
}
