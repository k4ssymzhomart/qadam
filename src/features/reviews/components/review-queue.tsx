'use client'
import Link from 'next/link'
import { useTranslations } from 'next-intl'
import { useEffect, useId, useRef } from 'react'
import { Button } from '@/components/ui/button'
import { Menu } from '@/components/ui/menu'
import { Tag } from '@/components/ui/tag'
import { cn } from '@/lib/cn'
import type { ReviewRow } from '../types'
import { reviewHref } from './use-leaving'
import { Words } from './words'

/** A waiting work as it stands beside another one */
export type QueueItem = Pick<ReviewRow, 'id' | 'title' | 'who' | 'when' | 'round'>
type ReviewQueueProps = { rows: QueueItem[]; currentId: string; onGo: (id: string) => void; className?: string }

/** Beside the work from 1440 px (docs/02 §6.8): everything that waits, oldest first, the work on the screen in lilac. */
export function ReviewQueuePane({ rows, currentId, onGo, className }: ReviewQueueProps) {
  const t = useTranslations('teacher.review')
  const tProjects = useTranslations('projects')
  const titleId = useId()
  const pane = useRef<HTMLElement>(null)
  const current = useRef<HTMLAnchorElement>(null)
  // The work on the screen in the middle of the pane. `scrollIntoView` would move the page as well
  useEffect(() => {
    const row = current.current
    if (row && pane.current) pane.current.scrollTop = row.offsetTop - (pane.current.clientHeight - row.offsetHeight) / 2
  }, [currentId])
  return (
    <nav ref={pane} aria-labelledby={titleId} className={cn('px-3 py-6', className)} data-testid="review-queue-pane">
      <h2 id={titleId} className="px-3 pb-3 text-body-strong">
        {t('queue', { n: String(rows.length) })}
      </h2>
      {rows.length === 0 && <p className="px-3 text-label text-muted">{t('empty')}</p>}
      <ul className="flex flex-col gap-1">
        {rows.map(({ id, title, who, when, round }) => {
          const isCurrent = id === currentId
          return (
            <li key={id}>
              <Link
                ref={isCurrent ? current : undefined}
                href={reviewHref(id)}
                aria-current={isCurrent ? 'page' : undefined}
                onNavigate={(event) => {
                  event.preventDefault()
                  onGo(id)
                }}
                className={cn(
                  'flex flex-col gap-0.5 rounded-field px-3 py-2.5 transition-colors duration-(--dur-fast) ease-standard',
                  isCurrent ? 'bg-lilac' : 'hover:bg-mist',
                )}
                data-testid="review-queue-item"
                data-id={id}
              >
                <span className="line-clamp-2 text-label text-ink wrap-anywhere">{title}</span>
                <span className={cn('text-small', isCurrent ? 'text-violet-press' : 'text-muted')}>
                  <Words text={`${who} · ${when}`} />
                </span>
                {round > 1 && (
                  <Tag
                    tone={isCurrent ? 'swap' : 'quiet'}
                    label={tProjects('round', { n: String(round) })}
                    className="mt-1 self-start"
                  />
                )}
              </Link>
            </li>
          )
        })}
      </ul>
    </nav>
  )
}

/** «10 класс» and «ждёт 2 дня» stay together; a long name in front of them may break */
const together = (text: string) =>
  text
    .split(' · ')
    .map((part, i) => (i > 0 ? part.replaceAll(' ', '\u00a0') : part))
    .join(' · ')

/** The same in the header, from 1200 px, where the third pane does not fit. */
export function ReviewQueueMenu({ rows, currentId, onGo, className }: ReviewQueueProps) {
  const t = useTranslations('teacher.review')
  if (rows.length === 0) return null
  return (
    <Menu
      label={t('title')}
      items={rows.map(({ id, title, who, when }) => ({
        key: id,
        label: title,
        description: together(`${who} · ${when}`),
        selected: id === currentId,
        onSelect: () => onGo(id),
        testId: 'review-queue-option',
      }))}
      trigger={
        <Button variant="soft" size="sm" iconRight="chevron-down" data-testid="review-queue-menu">
          {t('queue', { n: String(rows.length) })}
        </Button>
      }
      className={className}
    />
  )
}
