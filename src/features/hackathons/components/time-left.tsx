'use client'
import { useRouter } from 'next/navigation'
import { useTranslations } from 'next-intl'
import { useEffect, useEffectEvent, useState } from 'react'
import type { TimeLeft as Left } from '../types'
import { timeLeftAfter } from '../view'

const TICK_MS = 10_000

type TimeLeftProps = {
  /** As the server counted it; with new numbers give it a new `key` */
  start: Left
  /** «21 дек., 18:00» */
  until: string | null
}

/**
 * «До дедлайна 1 дн. 3 ч», and the same as a date. The first render shows the server's numbers, so nothing jumps, and
 * from then on only the time that has passed on this device counts: its clock may be wrong. No live region: a screen
 * reader would speak every minute. When the time is over, the page is read again.
 */
export function TimeLeft({ start, until }: TimeLeftProps) {
  const t = useTranslations('hackathons')
  const router = useRouter()
  const [left, setLeft] = useState<Left | null>(start)
  const tick = useEffectEvent((since: number) => {
    const next = timeLeftAfter(start, Date.now() - since)
    if (JSON.stringify(next) === JSON.stringify(left)) return
    setLeft(next)
    if (!next) router.refresh()
  })
  useEffect(() => {
    const since = Date.now()
    const timer = setInterval(() => tick(since), TICK_MS)
    // A phone stops the timer while the page is out of sight
    const seen = () => tick(since)
    document.addEventListener('visibilitychange', seen)
    return () => {
      clearInterval(timer)
      document.removeEventListener('visibilitychange', seen)
    }
  }, [])

  const { days: d, hours: h, minutes: m } = left ?? { days: 0, hours: 0, minutes: 0 }
  const time = d > 0 ? t('leftDays', { d, h }) : h > 0 ? t('leftHours', { h, m }) : t('leftMinutes', { m })
  return (
    <p className="flex flex-col gap-0.5" data-testid="hackathon-deadline">
      <span className="text-body-strong tabular-nums">{t('deadline', { time })}</span>
      {until && <span className="text-small text-muted">{t('submitUntil', { time: until })}</span>}
    </p>
  )
}
export const timeKey = ({ days, hours, minutes }: Left) => `${days}-${hours}-${minutes}`
