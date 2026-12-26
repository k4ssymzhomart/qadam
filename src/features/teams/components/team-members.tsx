'use client'
import { useTranslations } from 'next-intl'
import { Avatar } from '@/components/ui/avatar'
import { Button } from '@/components/ui/button'
import { ConfirmSheet } from '@/components/ui/confirm-sheet'
import { IconButton } from '@/components/ui/icon-button'
import { ListRow } from '@/components/ui/list-row'
import { Menu, type MenuItem } from '@/components/ui/menu'
import { SectionHeader } from '@/components/ui/section-header'
import { Tag } from '@/components/ui/tag'
import { restoreFocus, whatWasPressed, type Pressed } from '@/lib/restore-focus'
import { useAct } from '@/lib/use-act'
import { useSheet, type SheetState } from '@/lib/use-sheet'
import { removeMember } from '../actions'
import { roleLabel } from '../roles'
import type { TeamMember } from '../types'
import type { TeamState } from '../view'
import { HandOverSheet } from './hand-over-sheet'

type TeamMembersProps = {
  teamId: string
  members: readonly TeamMember[]
  state: TeamState | null
  frozen: boolean
}

/** The menu or the button that opened a sheet may be gone when it has closed: on from the heading then. */
const keepingFocus = (sheet: SheetState, pressed: Pressed | null): SheetState => ({
  ...sheet,
  onAfterClose: () => {
    sheet.onAfterClose()
    requestAnimationFrame(() => restoreFocus(pressed))
  },
})

/** Everybody in the team. Leads remove people, the owner hands the team over (P4-S12); the lead can change at any time. */
export function TeamMembers({ teamId, members, state, frozen }: TeamMembersProps) {
  const t = useTranslations('teams')
  const tUi = useTranslations('ui')
  const tErrors = useTranslations('errors')
  const removal = useSheet<{ member: TeamMember; pressed: Pressed | null }>()
  const handOver = useSheet<{ to: string | null; pressed: Pressed | null }>()
  const [, act] = useAct()

  const owner = state === 'owner'
  const leads = owner || state === 'lead'
  const nameOf = (member: TeamMember) => member.name ?? t('member')
  const aboutOf = ({ grade, roleTitle }: TeamMember) =>
    [grade, roleTitle && roleLabel(roleTitle, t)].filter(Boolean).join(' · ')

  const leaving = removal.value?.member
  const remove = () => {
    if (!leaving) return
    return act(() => removeMember({ teamId, userId: leaving.id }), { done: t('removed'), onOk: removal.close })
  }

  const actionsFor = (member: TeamMember): MenuItem[] => {
    if (!leads || member.isMe || member.isOwner) return []
    const items: MenuItem[] = []
    // An account that the school does not confirm could not lead
    if (owner && member.name !== null)
      items.push({
        key: 'hand-over',
        label: t('handOver'),
        onSelect: () => handOver.show({ to: member.id, pressed: whatWasPressed() }),
        testId: 'member-hand-over',
      })
    if (!frozen)
      items.push({
        key: 'remove',
        label: t('remove'),
        onSelect: () => removal.show({ member, pressed: whatWasPressed() }),
        testId: 'member-remove',
      })
    return items
  }

  return (
    <section data-testid="team-members">
      <SectionHeader title={t('members')} className="mt-0" />
      <ul>
        {members.map((member) => {
          const name = nameOf(member)
          const items = actionsFor(member)
          return (
            <ListRow
              key={member.id}
              as="li"
              leading={<Avatar name={name} preset={member.avatar ?? undefined} size={40} decorative />}
              label={name}
              sublabel={aboutOf(member) || undefined}
              trailing="button"
              trailingContent={
                member.isLead || items.length > 0 ? (
                  <span className="flex min-w-0 items-center gap-2 wrap-anywhere">
                    {member.isLead && <Tag tone="quiet" label={t('lead')} />}
                    {items.length > 0 && (
                      <Menu
                        label={tUi('actionsFor', { name })}
                        items={items}
                        className="-my-2 -mr-2.5"
                        trigger={(props) => (
                          <IconButton
                            {...props}
                            glyph="more"
                            label={tUi('actionsFor', { name })}
                            data-testid="member-menu"
                          />
                        )}
                      />
                    )}
                  </span>
                ) : undefined
              }
              data-testid="team-member"
              data-id={member.id}
            />
          )
        })}
      </ul>
      {owner && !frozen && (
        // In place of the button «Выйти из команды» that everybody else has
        <div className="border-t border-line" data-testid="team-owner-leave">
          <ListRow
            label={t('leave')}
            sublabel={tErrors('owner_cannot_leave')}
            trailing="button"
            trailingContent={
              <Button
                variant="soft"
                size="sm"
                onClick={() => handOver.show({ to: null, pressed: whatWasPressed() })}
                data-testid="team-hand-over"
              >
                {t('handOver')}
              </Button>
            }
          />
        </div>
      )}

      {removal.value && (
        <ConfirmSheet
          {...keepingFocus(removal.sheet, removal.value.pressed)}
          art="door"
          title={leaving?.name ? t('removeConfirm', { name: leaving.name }) : t('removeConfirmMember')}
          body={t(leaving?.roleTitle ? 'removeBody' : 'newApplicationNeeded')}
          confirmLabel={t('remove')}
          onConfirm={remove}
          data-testid="member-remove-sheet"
        />
      )}
      {handOver.value && (
        <HandOverSheet
          {...keepingFocus(handOver.sheet, handOver.value.pressed)}
          teamId={teamId}
          to={handOver.value.to}
          members={members
            .filter((member) => !member.isMe && member.name !== null)
            .map((member) => ({ id: member.id, label: nameOf(member), description: aboutOf(member) }))}
        />
      )}
    </section>
  )
}
