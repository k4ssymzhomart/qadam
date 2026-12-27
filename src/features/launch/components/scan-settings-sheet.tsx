'use client'
import { useTranslations } from 'next-intl'
import type { ReactNode } from 'react'
import { playScanSound } from '@/components/qr/scan-sound'
import { Button } from '@/components/ui/button'
import { ListRow } from '@/components/ui/list-row'
import { Sheet } from '@/components/ui/sheet'
import { Toggle } from '@/components/ui/toggle'
import { setScanPrefs, useScanPrefs } from '../scan-prefs'

type ScanSettingsSheetProps = {
  open: boolean
  onClose: () => void
  /** The way to what else this person does here */
  elsewhere?: ReactNode
}

/** The switches of the scanner; they hold for this phone (docs/02 §7.26). */
export function ScanSettingsSheet({ open, onClose, elsewhere }: ScanSettingsSheetProps) {
  const t = useTranslations('launch.scan')
  const ui = useTranslations('ui')
  const { sound, autoReturn } = useScanPrefs()
  return (
    <Sheet
      open={open}
      onClose={onClose}
      title={t('settings')}
      footer={
        <Button variant="soft" block onClick={onClose}>
          {ui('close')}
        </Button>
      }
      data-testid="scan-settings-sheet"
    >
      <div>
        <ListRow
          label={t('sound')}
          trailing="toggle"
          trailingContent={
            <Toggle
              checked={sound}
              onCheckedChange={(on) => {
                setScanPrefs({ sound: on })
                if (on) void playScanSound('good', Infinity) // what green sounds like, and whether this phone is mute
              }}
              data-testid="scan-sound"
            />
          }
        />
        <ListRow
          label={t('autoReturn')}
          sublabel={t('autoReturnHint')}
          trailing="toggle"
          trailingContent={
            <Toggle
              checked={autoReturn}
              onCheckedChange={(on) => setScanPrefs({ autoReturn: on })}
              data-testid="scan-auto-return"
            />
          }
        />
      </div>
      {elsewhere}
    </Sheet>
  )
}
