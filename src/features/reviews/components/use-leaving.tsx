'use client'
import { useRouter } from 'next/navigation'
import { useTranslations } from 'next-intl'
import { useEffect, useEffectEvent, useState } from 'react'
import { ConfirmSheet } from '@/components/ui/confirm-sheet'
import { useLeaveGuard } from '@/lib/use-leave-guard'
import { useSheet } from '@/lib/use-sheet'

export const QUEUE = '/teacher/reviews'
export const reviewHref = (id: string) => `${QUEUE}/${id}`

type WithNavigation = Window & {
  navigation?: { currentEntry: { index: number } | null; entries: () => { url: string | null }[] }
}

/**
 * How many steps back the last page lies that is no review; 0 when there is none, so nobody is led out of the app. A review
 * can lie in between: the entry of the leave guard stays behind when the page is reloaded.
 */
function stepsBack(): number {
  const { navigation, history } = window as WithNavigation
  if (!navigation?.currentEntry) return history.length > 1 ? 1 : 0 // Safari before 26 only counts its pages
  const { index } = navigation.currentEntry
  const isReview = ({ url }: { url: string | null }) => url !== null && new URL(url).pathname.startsWith(`${QUEUE}/`)
  const last = navigation
    .entries()
    .slice(0, index)
    .findLastIndex((entry) => !isReview(entry))
  return last < 0 ? 0 : index - last
}

/** A click that takes this tab to another page of the app: also in the rail, which stays beside a review */
function pageOf(event: MouseEvent): string | null {
  const link = event.target instanceof Element && event.target.closest<HTMLAnchorElement>('a[href]')
  if (!link || event.defaultPrevented || event.button !== 0) return null
  if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return null
  if (link.target === '_blank' || link.hasAttribute('download') || link.origin !== window.location.origin) return null
  return link.pathname === window.location.pathname ? null : link.pathname + link.search
}

/**
 * Every way away from a review: back, another work, a link in the rail. With something filled in it asks first. From work to
 * work the address is replaced, so «back» leads to the list and its filters, however many works were read.
 */
export function useLeaving(dirty: boolean) {
  const router = useRouter()
  const t = useTranslations('volunteer.form')
  /** null: back to where the teacher came from */
  const question = useSheet<{ to: string | null }>()
  const [gone, setGone] = useState(false)
  const release = useLeaveGuard({
    dirty: dirty && !gone,
    asking: question.value !== null,
    onBack: () => question.show({ to: null }),
  })

  const go = async (to: string | null) => {
    setGone(true)
    await release()
    if (to) return to.startsWith(`${QUEUE}/`) ? router.replace(to) : router.push(to)
    const steps = stepsBack()
    if (steps) window.history.go(-steps)
    else router.push(QUEUE)
  }

  const onClick = useEffectEvent((event: MouseEvent) => {
    const to = pageOf(event)
    if (to === null) return
    event.preventDefault() // the router leaves such a click alone
    question.show({ to })
  })
  useEffect(() => {
    if (!dirty) return
    const listen = (event: MouseEvent) => onClick(event)
    window.addEventListener('click', listen, true)
    return () => window.removeEventListener('click', listen, true)
  }, [dirty])

  return {
    leave: (to: string | null) => (dirty ? question.show({ to }) : void go(to)),
    /** Nothing is left to ask about: it was saved while the question stood there */
    settle: question.close,
    question: question.value && (
      <ConfirmSheet
        {...question.sheet}
        art="document"
        title={t('discardTitle')}
        body={t('discardBody')}
        confirmLabel={t('discardConfirm')}
        cancelLabel={t('discardStay')}
        onConfirm={() => {
          question.close()
          void go(question.value!.to)
        }}
        data-testid="review-discard"
      />
    ),
  }
}
