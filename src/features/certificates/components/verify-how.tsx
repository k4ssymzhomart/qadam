'use client'
import { useTranslations } from 'next-intl'
import { useState } from 'react'
import { Button } from '@/components/ui/button'
import { Sheet } from '@/components/ui/sheet'
import { TEXT_LINK } from '@/components/ui/text-link'
import { brand } from '@/config/brand'
import { cn } from '@/lib/cn'

/** «Как это работает» under the form (docs/02 §7.16) */
export function VerifyHow() {
  const t = useTranslations('verify')
  const tUi = useTranslations('ui')
  const [open, setOpen] = useState(false)
  const close = () => setOpen(false)
  return (
    <>
      <button
        type="button"
        aria-haspopup="dialog"
        onClick={() => setOpen(true)}
        className={cn(TEXT_LINK, 'self-start text-left text-violet')}
        data-testid="verify-how"
      >
        {t('how')}
      </button>
      <Sheet
        open={open}
        onClose={close}
        art="medal-check"
        title={t('how')}
        description={t('howBody', { brand: brand.name })}
        footer={
          <Button block onClick={close}>
            {tUi('close')}
          </Button>
        }
      />
    </>
  )
}
