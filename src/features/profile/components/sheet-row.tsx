'use client'
import { useTranslations } from 'next-intl'
import { useState, type ReactNode } from 'react'
import { Art } from '@/components/ui/art'
import { Button } from '@/components/ui/button'
import { ListRow } from '@/components/ui/list-row'
import { Sheet } from '@/components/ui/sheet'
import type { ArtName } from '@/config/art'

/** A row that opens a text rendered on the server, e.g. «Правила работы с данными». */
export function SheetRow({ art, label, children }: { art: ArtName; label: string; children: ReactNode }) {
  const t = useTranslations('ui')
  const [open, setOpen] = useState(false)
  return (
    <>
      <ListRow leading={<Art name={art} size={28} />} label={label} onClick={() => setOpen(true)} />
      <Sheet
        open={open}
        onClose={() => setOpen(false)}
        art={art}
        title={label}
        footer={
          <Button variant="ghost" block onClick={() => setOpen(false)}>
            {t('close')}
          </Button>
        }
      >
        {children}
      </Sheet>
    </>
  )
}
