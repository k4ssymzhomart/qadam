'use client'
import { useLocale, useTranslations } from 'next-intl'
import { useEffect, useMemo, useSyncExternalStore } from 'react'
import { ListRow } from '@/components/ui/list-row'
import { SettingsSection } from '@/components/ui/settings-section'
import { StatusPill } from '@/components/ui/status-pill'
import { Tag } from '@/components/ui/tag'
import { parseChecks, rememberCheck, savedChecks, type RecentCheck } from '../recent-checks'

function subscribe(changed: () => void) {
  window.addEventListener('storage', changed) // checked in another tab
  return () => window.removeEventListener('storage', changed)
}

/** Under the form, for a committee (docs/02 §7.16): what was checked on this device. A tap checks it once more. */
export function RecentChecks() {
  const t = useTranslations('verify')
  // null on the server, which does not know them
  const saved = useSyncExternalStore(subscribe, savedChecks, () => null)
  const checks = useMemo(() => (saved === null ? null : parseChecks(saved)), [saved])
  return (
    <SettingsSection title={t('recent')} footnote={t('recentNote')} className="mt-2" data-testid="verify-recent">
      {checks?.length === 0 && <p className="text-body text-muted">{t('recentEmpty')}</p>}
      {checks && checks.length > 0 && (
        <ul>
          {checks.map((check) => (
            <Row key={check.code} check={check} />
          ))}
        </ul>
      )}
    </SettingsSection>
  )
}

function Row({ check: { code, status, checkedAt } }: { check: RecentCheck }) {
  const t = useTranslations('verify')
  const tStatus = useTranslations('certificates.status')
  const day = checkedAt.date[useLocale()]
  const standing = status === 'valid' ? 'issued' : 'revoked'
  return (
    <ListRow
      as="li"
      href={`/verify/${code}`}
      prefetch={false} // to open it is a check, and those are counted
      label={
        <span className="tracking-code whitespace-nowrap tabular-nums @max-[16rem]:whitespace-normal">{code}</span>
      }
      sublabel={`${day}, ${checkedAt.time}`}
      trailing="tag"
      trailingContent={
        status === 'not_found' ? (
          <Tag tone="quiet" label={t('unknown')} />
        ) : (
          <StatusPill kind="certificate_status" status={standing} label={tStatus(standing)} />
        )
      }
    />
  )
}

/** On the page of a code, for a committee: puts this check on the list */
export function RememberCheck({ check }: { check: RecentCheck }) {
  useEffect(() => rememberCheck(check), [check])
  return null
}
