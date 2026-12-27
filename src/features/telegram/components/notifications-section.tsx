'use client'
import { useTranslations } from 'next-intl'
import { useOptimistic, useRef } from 'react'
import { Art } from '@/components/ui/art'
import { Button } from '@/components/ui/button'
import { ConfirmSheet } from '@/components/ui/confirm-sheet'
import { ListRow } from '@/components/ui/list-row'
import { Notice } from '@/components/ui/notice'
import { SettingsSection } from '@/components/ui/settings-section'
import { useToast } from '@/components/ui/toast'
import { Toggle } from '@/components/ui/toggle'
import type { ArtName } from '@/config/art'
import { useAct } from '@/lib/use-act'
import { useSheet } from '@/lib/use-sheet'
import { saveNotificationPrefs, unlinkTelegram } from '../actions'
import { isGroupOn, withGroup, type NotificationGroupName } from '../groups'
import type { NotificationPrefs, TelegramLink } from '../types'
import { useTelegramLink } from './use-telegram-link'

/** docs/02 §4.6, the row of the settings */
const ART: Record<NotificationGroupName, ArtName> = {
  forYou: 'megaphone',
  mySignups: 'party',
  reminders: 'alarm',
  reviews: 'clipboard',
  teams: 'blocks',
  certificates: 'rosette',
  digest: 'plan',
  staffDigest: 'plan',
}

type NotificationsSectionProps = {
  role: string
  link: TelegramLink | null
  prefs: NotificationPrefs
  /** The switches of this role under «Присылать в Telegram» */
  groups: readonly NotificationGroupName[]
}

/** «Уведомления» of the settings (P7-S7, P7-S10): the Telegram of this account, and what is sent there. */
export function NotificationsSection({ role, link, prefs, groups }: NotificationsSectionProps) {
  const t = useTranslations('settings')
  return (
    <SettingsSection
      card
      id="notifications"
      title={t('notifications.title')}
      footnote={
        <>
          {t('notifications.inAppNote')} {t('quietHours')}
        </>
      }
      data-testid="settings-notifications"
    >
      {/* Over the switches: none of them does anything before Telegram is linked */}
      {link ? <LinkedRow role={role} link={link} /> : <ConnectRow role={role} />}
      <Switches prefs={prefs} groups={groups} />
    </SettingsSection>
  )
}

function ConnectRow({ role }: { role: string }) {
  const t = useTranslations('settings.telegram')
  const { start, sheet } = useTelegramLink(role)
  return (
    <>
      <ListRow
        leading={<Art name="phone" size={28} />}
        label={t('connect')}
        onClick={start}
        data-testid="settings-telegram-connect"
      />
      {sheet}
    </>
  )
}

function LinkedRow({ role, link }: { role: string; link: TelegramLink }) {
  const t = useTranslations('settings.telegram')
  const { value: asking, show, close, sheet } = useSheet<true>()
  const [, act] = useAct()
  return (
    <>
      <ListRow
        leading={<Art name="phone" size={28} />}
        label={t('connected')}
        sublabel={link.username ? t('connectedAs', { username: link.username }) : undefined}
        trailing="button"
        trailingContent={
          <Button variant="soft" size="sm" onClick={() => show(true)} data-testid="settings-telegram-unlink">
            {t('unlink')}
          </Button>
        }
        data-testid="settings-telegram-status"
      />
      {link.blocked && (
        <Notice tone="warning" className="my-3" data-testid="settings-telegram-blocked">
          {t('blocked', { role })}
        </Notice>
      )}
      {asking && (
        <ConfirmSheet
          {...sheet}
          art="phone"
          title={t('unlinkTitle')}
          body={t('unlinkBody')}
          confirmLabel={t('unlink')}
          onConfirm={() => act(unlinkTelegram, { done: t('unlinked'), onOk: close })}
        />
      )}
    </>
  )
}

/**
 * Each switch answers under the finger and goes back when the server refuses. Every tap sends all of them as they stand, so a
 * second one does not have to wait for the first, and only the last one is confirmed.
 */
function Switches({ prefs, groups }: Pick<NotificationsSectionProps, 'prefs' | 'groups'>) {
  const t = useTranslations('settings.notifications')
  const tUi = useTranslations('ui')
  const toast = useToast()
  const [, act] = useAct()
  const [shown, show] = useOptimistic(prefs)
  const newest = useRef(0)

  const save = (next: NotificationPrefs) => {
    const mine = ++newest.current
    void act(
      () => {
        show(next)
        return saveNotificationPrefs(next)
      },
      {
        onOk: () => {
          if (mine === newest.current) toast.show({ message: tUi('saved') })
        },
        onError: () => mine !== newest.current,
      },
    )
  }
  return (
    <>
      <ListRow
        leading={<Art name="bell" size={28} />}
        label={t('telegramOn')}
        trailing="toggle"
        trailingContent={
          <Toggle
            checked={shown.telegram}
            onCheckedChange={(telegram) => save({ ...shown, telegram })}
            data-testid="settings-telegram-master"
          />
        }
      />
      {groups.map((group) => (
        <ListRow
          key={group}
          leading={<Art name={ART[group]} size={28} />}
          label={t(`group.${group}`)}
          trailing="toggle"
          trailingContent={
            <Toggle
              checked={isGroupOn(group, shown.muted)}
              disabled={!shown.telegram}
              onCheckedChange={(on) => save({ ...shown, muted: withGroup(group, on, shown.muted) })}
              data-testid={`settings-notif-${group}`}
            />
          }
        />
      ))}
    </>
  )
}
