import { useTranslations } from 'next-intl'
import type { ReactNode } from 'react'
import { EmptyState } from '@/components/ui/empty-state'
import { SettingsSection } from '@/components/ui/settings-section'
import { StatusPill } from '@/components/ui/status-pill'
import { Tag } from '@/components/ui/tag'
import type { Subject } from '@/config/subjects'
import { approveDeputy, setTeacherStatus, setUserRole } from '../actions'
import type { TeacherRow } from '../types'
import { ActionButton } from './action-button'
import { PersonRow } from './person-row'
import { ReasonButton } from './reason-button'

const GROUPS = ['pending', 'verified', 'revoked', 'rejected'] as const

type TeachersViewProps = {
  teachers: TeacherRow[]
  /** The viewer: nobody decides about themselves */
  selfId: string
  /** An admin also gives and takes the rights of a school_admin */
  admin?: boolean
}

/** «Учителя» of one school, the ones who wait first (docs/02 §7.34) [ROLE3]. */
export function TeachersView({ teachers, selfId, admin }: TeachersViewProps) {
  const t = useTranslations('teacher.school')
  if (teachers.length === 0) return <EmptyState size="section" art="clipboard" title={t('noTeachers')} />
  return (
    <div className="flex flex-col lg:gap-6">
      {GROUPS.map((status) => {
        const group = teachers.filter((x) => x.status === status)
        if (group.length === 0) return null
        return (
          <SettingsSection card key={status} title={`${t(`group.${status}`)} · ${group.length}`}>
            <ul data-testid={`school-teachers-${status}`}>
              {group.map((teacher) => (
                <TeacherItem key={teacher.id} teacher={teacher} admin={admin} locked={teacher.id === selfId} />
              ))}
            </ul>
          </SettingsSection>
        )
      })}
    </div>
  )
}

type TeacherItemProps = {
  teacher: TeacherRow
  admin?: boolean
  locked?: boolean
  /** Replaces the usual buttons, e.g. in the queue of «Завуч» requests */
  actions?: ReactNode
}

export function TeacherItem({ teacher, admin, locked, actions }: TeacherItemProps) {
  const t = useTranslations('teacher')
  const tRole = useTranslations('common')
  const waiting = teacher.status === 'pending' && t('school.waitingSince', { date: teacher.since })
  const post = teacher.staffTitle ?? (teacher.isSchoolAdmin ? tRole('role.school_admin') : null)
  return (
    <PersonRow
      id={teacher.id}
      name={teacher.name}
      preset={teacher.preset}
      meta={[teacher.displayName, post, teacher.school, waiting].filter(Boolean).join(' · ')}
      tags={
        <>
          <StatusPill kind="teacher_status" status={teacher.status} label={t(`status.${teacher.status}`)} />
          {teacher.subjects.map((s) => (
            <Tag key={s} tone="quiet" label={tRole(`subjects.${s as Subject}`)} />
          ))}
          {teacher.deputyRequested && !teacher.isSchoolAdmin && <Tag label={t('school.deputyRequested')} />}
        </>
      }
      actions={locked ? null : (actions ?? <TeacherActions teacher={teacher} admin={admin} />)}
      data-testid="school-teacher-row"
    />
  )
}

function TeacherActions({ teacher, admin }: { teacher: TeacherRow; admin?: boolean }) {
  const t = useTranslations('teacher.school')
  const tAdmin = useTranslations('admin')
  const tUi = useTranslations('ui')
  const { id: userId, status } = teacher

  if (teacher.isSchoolAdmin) {
    if (!admin) return null // only an admin decides about another school_admin
    return (
      <ActionButton
        label={tAdmin('removeDeputy')}
        action={setUserRole.bind(null, { userId, role: 'teacher' })}
        done={tUi('done')}
        confirm={{ art: 'clipboard', title: tAdmin('removeDeputyTitle'), body: tAdmin('removeDeputyBody') }}
        data-testid="admin-deputy-remove"
      />
    )
  }
  if (status === 'rejected') return null // they send a new request themselves
  if (status === 'revoked')
    return (
      <ActionButton
        variant="soft"
        label={t('restoreAccess')}
        action={setTeacherStatus.bind(null, { userId, status: 'verified' })}
        done={tUi('done')}
        data-testid="school-teacher-restore"
      />
    )
  if (status === 'pending')
    return (
      <>
        <ActionButton
          variant="soft"
          label={t('confirm')}
          action={setTeacherStatus.bind(null, { userId, status: 'verified' })}
          done={t('teacherConfirmed')}
          data-testid="admin-teacher-approve"
        />
        <ReasonButton userId={userId} status="rejected" />
      </>
    )
  return (
    <>
      {admin && <PromoteButton userId={userId} />}
      <ReasonButton userId={userId} status="revoked" />
    </>
  )
}

/** «Назначить завучем»; confirms a waiting teacher in the same step. */
export function PromoteButton({ userId }: { userId: string }) {
  const tAdmin = useTranslations('admin')
  const tUi = useTranslations('ui')
  return (
    <ActionButton
      variant="soft"
      label={tAdmin('approveDeputy')}
      action={approveDeputy.bind(null, { userId })}
      done={tUi('done')}
      data-testid="admin-deputy-approve"
    />
  )
}
