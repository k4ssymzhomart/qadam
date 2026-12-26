'use client'
import { useTranslations } from 'next-intl'
import { Button } from '@/components/ui/button'
import { ListRow } from '@/components/ui/list-row'
import { SectionHeader } from '@/components/ui/section-header'
import { Tag } from '@/components/ui/tag'
import { useAct } from '@/lib/use-act'
import { useSheet } from '@/lib/use-sheet'
import { setRecruiting } from '../actions'
import { roleLabel } from '../roles'
import type { TeamPage } from '../types'
import { RolesEditorSheet } from './roles-editor-sheet'

type TeamRolesProps = {
  team: Pick<TeamPage, 'id' | 'roles' | 'isRecruiting' | 'acceptsApplications'>
  /** A lead of a team that can still change: closes the call, opens it again, edits the roles */
  editable: boolean
}

/** «Кого ищем»: one row per role. A team that takes nobody shows its roles without calling for people. */
export function TeamRoles({ team, editable }: TeamRolesProps) {
  const t = useTranslations('teams')
  const editor = useSheet<true>()
  const [pending, act] = useAct()
  const { id, roles, isRecruiting, acceptsApplications: looking } = team

  if (roles.length === 0 && !looking && !editable) return null
  const turn = () =>
    act(() => setRecruiting({ teamId: id, isRecruiting: !isRecruiting }), {
      done: t(isRecruiting ? 'closed' : 'reopened'),
    })
  return (
    <section data-testid="team-roles">
      <SectionHeader title={t(looking ? 'rolesTitle' : 'rolesInTeam')} className="mt-0" />
      {roles.length === 0 && looking && (
        // «любая роль» stands inside a sentence elsewhere
        <p className="text-body first-letter:uppercase">{t(editable ? 'anyRole' : 'noRoles')}</p>
      )}
      <ul>
        {roles.map((role) => {
          const filled = role.filled >= role.slots
          const free = !filled && (looking || editable) ? t('slots', { n: role.slots - role.filled }) : undefined
          return (
            <ListRow
              key={role.id}
              as="li"
              label={roleLabel(role.title, t)}
              sublabel={role.line ?? undefined}
              value={free}
              trailing={filled ? 'tag' : 'none'}
              trailingContent={filled ? <Tag tone="quiet" label={t('filled')} /> : undefined}
              data-testid="team-role"
              data-id={role.id}
            />
          )
        })}
      </ul>
      {editable && (
        <div className="mt-4 flex flex-wrap gap-2">
          <Button
            variant="soft"
            size="md"
            loading={pending}
            onClick={() => void turn()}
            data-testid={isRecruiting ? 'team-close' : 'team-reopen'}
          >
            {t(isRecruiting ? 'close' : 'reopen')}
          </Button>
          <Button variant="soft" size="md" onClick={() => editor.show(true)} data-testid="team-edit-roles">
            {t('editRoles')}
          </Button>
        </div>
      )}
      {editor.value && <RolesEditorSheet {...editor.sheet} teamId={id} roles={roles} />}
    </section>
  )
}
