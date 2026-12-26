'use client'
import { useTranslations } from 'next-intl'
import { useState } from 'react'
import { Art } from '@/components/ui/art'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { ConfirmSheet } from '@/components/ui/confirm-sheet'
import { useAct } from '@/lib/use-act'
import { useSheet } from '@/lib/use-sheet'
import { rotateJoinCode } from '../actions'
import { CopyCode } from './copy-code'

/** «Код школы» [N9]: the database keeps only a hash, so a code is visible once, in this component's memory. */
export function JoinCodeCard({ schoolId, className }: { schoolId?: string; className?: string }) {
  const t = useTranslations('teacher.school')
  const { value: asking, show, close, sheet } = useSheet<true>()
  const [code, setCode] = useState<string>()
  const [, act] = useAct()
  return (
    <Card as="section" tone="lilac" padding={24} title={t('code')} titleAs="h2" className={className}>
      <Art name="key" size={40} className="order-first" />
      <div aria-live="polite" className="flex flex-col gap-2">
        {code && <CopyCode code={code} data-testid="school-code-value" />}
        <p className="text-label text-muted">{t(code ? 'codeShownOnce' : 'codeBody')}</p>
      </div>
      <Button variant="white" tone="onLilac" size="md" onClick={() => show(true)} data-testid="school-new-code">
        {t('newCode')}
      </Button>
      {asking && (
        <ConfirmSheet
          {...sheet}
          art="key"
          title={t('newCodeTitle')}
          body={t('newCodeBody')}
          confirmLabel={t('showCode')}
          onConfirm={() =>
            act(() => rotateJoinCode({ schoolId }), {
              onOk: (data) => {
                setCode(data.code)
                close()
              },
            })
          }
        />
      )}
    </Card>
  )
}
