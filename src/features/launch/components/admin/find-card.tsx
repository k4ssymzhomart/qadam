'use client'
import { useTranslations } from 'next-intl'
import { useState } from 'react'
import { BentoCard } from '@/components/shell/bento-grid'
import { Button } from '@/components/ui/button'
import { FormSheet } from '@/components/ui/form-sheet'
import { SearchField } from '@/components/ui/search-field'
import { StatusPill } from '@/components/ui/status-pill'
import { Tag } from '@/components/ui/tag'
import { TextArea } from '@/components/ui/text-area'
import { ActionButton } from '@/features/admin/components/action-button'
import { PersonRow } from '@/features/admin/components/person-row'
import { useAct } from '@/lib/use-act'
import { useSheet, type SheetState } from '@/lib/use-sheet'
import { findCoupons, voidCoupon } from '../../actions'
import type { FoundCoupon } from '../../types'
import { useSearch } from './use-search'

const SHORTEST = 3
/** The database gives no more; see `staff_find_coupons` */
const AT_MOST = 20
const REASON = { min: 3, max: 300 }
const STATUS = {
  active: 'launch.coupon.active',
  redeemed: 'launch.shift.tagRedeemed',
  void: 'launch.shift.tagVoid',
} as const

type FindCardProps = {
  campaignId: string
  /** The admin also takes a void back */
  isAdmin: boolean
}

/** «Найти купон» (P6-S5), the help desk: a first name and an initial, never a token or an address. */
export function FindCard({ campaignId, isAdmin }: FindCardProps) {
  const t = useTranslations('launch.admin')
  const tUi = useTranslations('ui')
  const [query, setQuery] = useState('')
  const [short, setShort] = useState(false)
  const ask = (next: string) => findCoupons({ campaignId, query: next })
  const { found, searching, search, again, readAgain, change } = useSearch<FoundCoupon>(ask, SHORTEST)

  return (
    <BentoCard span={isAdmin ? 12 : 8} title={t('find')} data-testid="campaign-find">
      <SearchField
        value={query}
        onChange={setQuery}
        onDebouncedChange={(next) => {
          setShort(next.trim() !== '' && next.trim().length < SHORTEST)
          search(next)
        }}
        onSubmit={again}
        aria-label={`${t('find')}: ${t('findHint')}`}
        maxLength={60}
        resultCount={found?.rows.length}
        autoCapitalize="none"
        autoCorrect="off"
        spellCheck={false}
        data-testid="campaign-find-input"
      />
      <p className="text-label text-muted empty:hidden" aria-live="polite">
        {short
          ? t('findShort')
          : !found
            ? t('findHint') // under the field: a phone has no room for it inside
            : found.rows.length === 0
              ? tUi('nothingFound')
              : found.rows.length === AT_MOST && t('findLimit', { n: AT_MOST })}
      </p>
      {found && found.rows.length > 0 && (
        <ul aria-busy={searching || undefined}>
          {found.rows.map((coupon) => (
            <CouponRow
              key={coupon.id}
              coupon={coupon}
              isAdmin={isAdmin}
              onChanged={(status) => change((row) => (row.id === coupon.id ? { ...row, status } : row))}
              // Somebody else was first, or it was redeemed meanwhile: the message stays, the rows tell the truth
              onRefused={() => void readAgain()}
            />
          ))}
        </ul>
      )}
    </BentoCard>
  )
}

type CouponRowProps = {
  coupon: FoundCoupon
  isAdmin: boolean
  onChanged: (status: FoundCoupon['status']) => void
  onRefused: () => void
}

function CouponRow({ coupon, isAdmin, onChanged, onRefused }: CouponRowProps) {
  const t = useTranslations('launch.admin')
  const tAll = useTranslations()
  const code = coupon.shortCode
  const facts = [
    coupon.grade,
    t('issuedAt', { time: coupon.issuedAt }),
    coupon.redeemedAt && t('redeemedAt', { time: coupon.redeemedAt }),
    coupon.redeemedBy && tAll('launch.result.usedBy', { coordinator: coupon.redeemedBy }),
  ]
  return (
    <PersonRow
      id={coupon.id}
      name={coupon.holder ?? code}
      preset={null}
      meta={facts.filter(Boolean).join(' · ')}
      tags={
        <>
          <span className="text-body-strong tracking-code tabular-nums">{code}</span>
          <StatusPill kind="coupon_status" status={coupon.status} label={tAll(STATUS[coupon.status])} />
          {coupon.isTest && <Tag tone="quiet" label={tAll('launch.result.test')} />}
        </>
      }
      actions={
        coupon.status === 'active' ? (
          <VoidButton coupon={coupon} onVoid={() => onChanged('void')} onRefused={onRefused} />
        ) : (
          coupon.status === 'void' &&
          isAdmin && (
            <ActionButton
              variant="soft"
              label={t('reinstate')}
              aria-label={t('reinstateNamed', { code })}
              action={async () => {
                const result = await voidCoupon({ couponId: coupon.id, reinstate: true })
                if (!result.ok) onRefused()
                return result
              }}
              done={t('reinstated')}
              onDone={() => onChanged('active')}
              data-testid="campaign-reinstate"
            />
          )
        )
      }
      data-testid="campaign-find-row"
    />
  )
}

type VoidProps = { coupon: FoundCoupon; onVoid: () => void; onRefused: () => void }

function VoidButton(props: VoidProps) {
  const t = useTranslations('launch.admin')
  const { value, show, sheet } = useSheet<true>()
  // Here and not in the sheet: this button leaves with the decision, and `useAct` then looks after the focus
  const [pending, act] = useAct()
  return (
    <>
      <Button
        variant="ghost"
        size="sm"
        onClick={() => show(true)}
        aria-label={t('voidNamed', { code: props.coupon.shortCode })}
        data-testid="campaign-void"
      >
        {t('voidCta')}
      </Button>
      {value && <VoidSheet {...props} sheet={sheet} pending={pending} act={act} />}
    </>
  )
}

type VoidSheetProps = VoidProps & { sheet: SheetState; pending: boolean; act: ReturnType<typeof useAct>[1] }

function VoidSheet({ coupon, onVoid, onRefused, sheet, pending, act }: VoidSheetProps) {
  const t = useTranslations('launch.admin')
  const tAll = useTranslations()
  const hint = tAll('teacher.school.reasonHint')
  const [reason, setReason] = useState('')
  const [error, setError] = useState<string>()
  const submit = () => {
    const { length } = reason.trim()
    if (length < REASON.min || length > REASON.max) return setError(hint)
    return act(() => voidCoupon({ couponId: coupon.id, reason, reinstate: false }), {
      done: tAll('launch.coupon.voidTitle'),
      onOk: () => {
        sheet.onClose()
        onVoid()
      },
      onError: ({ field }) => {
        if (field === 'reason') {
          setError(hint)
          return true
        }
        sheet.onClose() // asking again would not help
        onRefused()
      },
    })
  }
  return (
    <FormSheet
      {...sheet}
      art="gift"
      title={t('voidTitle', { code: coupon.shortCode })}
      description={t('voidBody')}
      submitLabel={t('voidCta')}
      submitTestId="campaign-void-confirm"
      pending={pending}
      onSubmit={submit}
      data-testid="campaign-void-sheet"
    >
      <TextArea
        label={t('voidReason')}
        hint={hint}
        error={error}
        counter={REASON.max}
        value={reason}
        onChange={(e) => {
          setReason(e.target.value)
          setError(undefined)
        }}
        data-testid="campaign-void-reason"
      />
    </FormSheet>
  )
}
