'use client'
import { useTranslations } from 'next-intl'
import { Button } from '@/components/ui/button'
import { Notice } from '@/components/ui/notice'

type OtherTextProps = {
  /** The name of the field */
  label: string
  text: string
  onSettle: (stays: 'mine' | 'theirs') => void
  'data-testid': string
}

/**
 * Under a field whose text somebody else has changed while it was being written here (P4-S15): their text, and which of the
 * two stays. Until then the page keeps mine and the database theirs.
 */
export function OtherText({ label, text, onSettle, ...rest }: OtherTextProps) {
  const t = useTranslations('projects.builder')
  const answer = (stays: 'mine' | 'theirs', name: string) => (
    <Button
      variant="soft"
      size="md"
      aria-label={`${name}: ${label}`}
      onClick={() => onSettle(stays)}
      data-testid={`other-text-${stays}`}
    >
      {name}
    </Button>
  )
  return (
    <Notice
      tone="warning"
      action={
        <>
          {answer('mine', t('keepMine'))}
          {answer('theirs', t('takeTheirs'))}
        </>
      }
      {...rest}
    >
      <p>{t('otherText')}</p>
      {/* It can be long: not read out by itself, and scrolled with the keyboard too */}
      <div
        role="group"
        aria-label={label}
        aria-live="off"
        tabIndex={0}
        className="mt-3 max-h-60 overflow-y-auto rounded-field bg-white p-4 text-body wrap-anywhere whitespace-pre-wrap text-ink"
        data-testid="other-text"
      >
        {text}
      </div>
    </Notice>
  )
}
