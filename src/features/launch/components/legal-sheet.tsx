'use client'
import { useTranslations } from 'next-intl'
import { useState, type MouseEvent, type ReactNode } from 'react'
import { Button } from '@/components/ui/button'
import { Notice } from '@/components/ui/notice'
import { Sheet } from '@/components/ui/sheet'
import { Spinner } from '@/components/ui/spinner'
import { readLegalText } from '../legal-text'

type Doc = 'terms' | 'privacy'

/**
 * The rules and the privacy policy over a form, so that nothing typed is lost (docs/02 §7.24). `open(doc)` is the click of a
 * link to the page with the same text. The text comes when somebody asks for it: `/go` does not carry it.
 */
export function useLegalSheet() {
  const t = useTranslations()
  const [doc, setDoc] = useState<Doc>('terms')
  const [shown, setShown] = useState(false)
  const [texts, setTexts] = useState<Partial<Record<Doc, ReactNode>>>({})
  const [failed, setFailed] = useState(false)

  const read = async (which: Doc) => {
    setFailed(false)
    try {
      const text = await readLegalText(which)
      setTexts((before) => ({ ...before, [which]: text }))
    } catch {
      setFailed(true)
    }
  }
  const open = (which: Doc) => (event: MouseEvent) => {
    if (event.metaKey || event.ctrlKey || event.shiftKey) return // a tab of its own
    event.preventDefault()
    setDoc(which)
    setShown(true)
    if (!(which in texts)) void read(which)
  }

  const sheet = (
    <Sheet
      open={shown}
      onClose={() => setShown(false)}
      size="tall"
      reading
      width={640}
      title={doc === 'terms' ? t('onboarding.termsTitle') : t('onboarding.privacyTitle')}
      data-testid="go-legal-sheet"
    >
      {texts[doc] ?? (failed ? <NotRead onRetry={() => void read(doc)} /> : <Reading />)}
    </Sheet>
  )
  return { open, sheet }
}

const Reading = () => (
  <div className="flex justify-center py-16">
    <Spinner />
  </div>
)

function NotRead({ onRetry }: { onRetry: () => void }) {
  const t = useTranslations('launch.go')
  const ui = useTranslations('ui')
  return (
    <Notice
      tone="danger"
      live="alert"
      action={
        <Button variant="white" size="md" onClick={onRetry}>
          {ui('retry')}
        </Button>
      }
    >
      {t('failed')}
    </Notice>
  )
}
