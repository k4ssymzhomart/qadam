// The health card of /admin (P7-S20): first whether something has to be done and what, then the numbers behind it.
import { getLocale, getTranslations } from 'next-intl/server'
import type { ReactNode } from 'react'
import { BentoCard } from '@/components/shell/bento-grid'
import { Glyph } from '@/components/ui/glyph'
import { Notice } from '@/components/ui/notice'
import { Skeleton } from '@/components/ui/skeleton'
import { getHealth, type Health } from '@/features/admin/health'
import type { Locale } from '@/i18n/locales'
import { cn } from '@/lib/cn'
import { formatFileSize, formatNumber, formatShortDateTime } from '@/lib/dates'
import { HealthRetry } from './health-retry'

const CARD = { span: 12, className: '@container md:col-span-2' } as const

/** Waits for Telegram up to three seconds: belongs into a `<Suspense>` with `HealthCardLoading`. */
export const HealthCard = async () => <HealthView health={await getHealth()} />

export async function HealthView({ health }: { health: Health | null }) {
  const [locale, t] = await Promise.all([getLocale() as Promise<Locale>, getTranslations('admin.health')])
  const state = health ? (health.warning ? 'warning' : 'ok') : 'unavailable'
  return (
    <BentoCard {...CARD} title={t('title')} data-testid="admin-health" data-state={state}>
      {health ? (
        <Numbers health={health} locale={locale} t={t} />
      ) : (
        <Notice action={<HealthRetry />}>{t(state)}</Notice>
      )}
    </BentoCard>
  )
}

export async function HealthCardLoading() {
  return (
    <BentoCard {...CARD} title={(await getTranslations('admin.health'))('title')}>
      <Skeleton variant="card" cardHeight={80} />
      <div className="grid gap-x-6 gap-y-5 md:grid-cols-2">
        <Skeleton count={7} className="gap-3.5" />
        <Skeleton count={9} className="gap-3.5" />
      </div>
    </BentoCard>
  )
}

type T = Awaited<ReturnType<typeof getTranslations<'admin.health'>>>

function Numbers({ health, locale, t }: { health: Health; locale: Locale; t: T }) {
  const { jobs, telegram, webhook, errors, storage } = health
  const n = (value: number) => formatNumber(value, locale)
  const time = (at: string) => formatShortDateTime(at, locale)
  const size = formatFileSize(storage.bytes, locale)
  const late = jobs.filter((job) => job.late).map((job) => t(`task.${job.task}`))
  /** What has to be done, the most urgent first */
  const todo = [
    webhook.state === 'missing' && t('fixWebhook'),
    late.length > 0 && t('fixJobs', { tasks: late.join(', ') }),
    errors.many && t('fixErrors', { n: n(errors.count) }),
    storage.much && t('fixStorage', { size }),
  ].filter((line) => line !== false)
  const { linked, blocked, pending, failed24h: failed, lastBotActivity } = telegram
  return (
    <>
      <Notice
        tone={health.warning ? 'warning' : 'success'}
        title={t(health.warning ? 'warning' : 'ok')}
        // 12rem: only text at 200 % on a phone is that narrow
        className="@max-[12rem]:p-3 @max-[12rem]:[&>svg]:hidden"
      >
        {todo.length > 0 ? (
          <ul className="flex flex-col gap-2" data-testid="admin-health-todo">
            {todo.map((line) => (
              <li key={line}>{line}</li>
            ))}
          </ul>
        ) : (
          t('nothing')
        )}
      </Notice>
      <div className="grid gap-x-6 gap-y-5 md:grid-cols-2">
        <ul className="flex flex-col gap-2">
          <Line warning={errors.many}>{t('errors', { n: n(errors.count) })}</Line>
          <Line warning={storage.much}>{t('storage', { size })}</Line>
          {webhook.state === 'off' && <Line>{t('telegramOff')}</Line>}
          {(webhook.state !== 'off' || linked > 0) && (
            <>
              <Line>{t('telegram', { linked: n(linked), pending: n(pending), failed: n(failed) })}</Line>
              <Line>{t('blocked', { n: n(blocked) })}</Line>
            </>
          )}
          {lastBotActivity && <Line>{t('lastBot', { time: time(lastBotActivity) })}</Line>}
          {webhook.state === 'missing' && <Line warning>{t('webhookOff')}</Line>}
          {webhook.state === 'unavailable' && <Line>{t('webhookUnknown')}</Line>}
          {webhook.state === 'set' && (
            <Line>
              {webhook.lastErrorAt
                ? t('webhook', { pending: n(webhook.pendingUpdates), time: time(webhook.lastErrorAt) })
                : t('webhookOk', { pending: n(webhook.pendingUpdates) })}
            </Line>
          )}
        </ul>
        <div className="flex flex-col gap-2">
          <h3 className="text-label font-semibold">{t('jobs')}</h3>
          <ul className="flex flex-col gap-2">
            {jobs.map((job) => (
              <Line key={job.task} warning={job.late} data-testid="admin-health-job" data-task={job.task}>
                {t('lastRun', { task: t(`task.${job.task}`), time: job.lastRunAt ? time(job.lastRunAt) : t('never') })}
              </Line>
            ))}
          </ul>
        </div>
      </div>
    </>
  )
}

type LineProps = { warning?: boolean; children: ReactNode; 'data-testid'?: string; 'data-task'?: string }

/** The amber one is named in the notice above: colour and glyph only help to find it again. */
function Line({ warning, children, ...rest }: LineProps) {
  return (
    <li className={cn('flex items-start gap-1.5 text-label', warning && 'text-warning-ink')} {...rest}>
      {warning && <Glyph name="alert" size={16} className="mt-0.5 shrink-0" />}
      <span className="min-w-0 break-words">{children}</span>
    </li>
  )
}
