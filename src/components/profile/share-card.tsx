'use client'
import { useTranslations } from 'next-intl'
import { useEffect, useState } from 'react'
import { createPortal } from 'react-dom'
import { isStandalone } from '@/components/pwa/install-store'
import { Art } from '@/components/ui/art'
import { Button } from '@/components/ui/button'
import { ListRow } from '@/components/ui/list-row'
import { Notice } from '@/components/ui/notice'
import { SegmentedControl } from '@/components/ui/segmented-control'
import { Sheet } from '@/components/ui/sheet'
import { Skeleton } from '@/components/ui/skeleton'
import { useToast } from '@/components/ui/toast'
import { Toggle } from '@/components/ui/toggle'
import { brand } from '@/config/brand'
import { trackClientEvent } from '@/features/analytics/actions'
import { save } from '@/features/export/download'
import { useSheet, type SheetState } from '@/lib/use-sheet'
import { drawShareCard, PIXELS, type ShareCardWords, type ShareFormat } from './draw-share-card'

/** «Поделиться карточкой», always there in the profile (P7-S14) [G3]. */
export function ShareCard({ words }: { words: ShareCardWords }) {
  const t = useTranslations('home')
  const { value, show, sheet } = useSheet<true>()
  return (
    <>
      <ListRow
        leading={<Art name="card" size={28} />}
        label={t('shareCard')}
        onClick={() => show(true)}
        data-testid="share-open"
      />
      {value && <ShareCardSheet words={words} sheet={sheet} />}
    </>
  )
}

const fileName = (format: ShareFormat) => `${brand.name.toLowerCase()}-${format}.png`
const pngFile = (content: BlobPart, format: ShareFormat) => new File([content], fileName(format), { type: 'image/png' })
/** Where files can be shared the system's sheet opens; everywhere else the picture is saved. */
const canShareFiles = () =>
  typeof navigator.canShare === 'function' && navigator.canShare({ files: [pngFile('png', 'story')] })

/** Most drawings take a blink, and a button that blinks with each of them would say nothing. */
const SLOW_AFTER_MS = 300

type Picture = { of: string; file: File; url: string }

/** Format, school, the picture itself. It is drawn before the tap: Safari opens its sheet only straight from one. */
export function ShareCardSheet({ words, sheet }: { words: ShareCardWords; sheet: SheetState }) {
  const t = useTranslations('home')
  const tUi = useTranslations('ui')
  const toast = useToast()
  const [format, setFormat] = useState<ShareFormat>('story')
  const [withSchool, setWithSchool] = useState(false)
  const [picture, setPicture] = useState<Picture | null>(null)
  const [slow, setSlow] = useState('')
  const [failed, setFailed] = useState('')
  const [attempt, setAttempt] = useState(0)
  const [busy, setBusy] = useState(false)
  const [shares] = useState(canShareFiles)
  const shown = { ...words, school: withSchool ? words.school : null }
  /** What the picture has to show: one of another choice is never sent */
  const wanted = JSON.stringify([format, shown])
  const round = attempt + wanted

  useEffect(() => {
    let gone = false
    const timer = setTimeout(() => setSlow(attempt + wanted), SLOW_AFTER_MS)
    const [format, shown] = JSON.parse(wanted) as [ShareFormat, ShareCardWords]
    drawShareCard(shown, format)
      .then(
        (blob) => {
          if (gone) return
          const file = pngFile(blob, format)
          setPicture({ of: wanted, file, url: URL.createObjectURL(file) })
        },
        () => !gone && setFailed(attempt + wanted),
      )
      .finally(() => clearTimeout(timer))
    return () => {
      gone = true
      clearTimeout(timer)
    }
  }, [wanted, attempt])
  const url = picture?.url
  useEffect(() => (url ? () => URL.revokeObjectURL(url) : undefined), [url])

  const ready = picture?.of === wanted ? picture.file : null
  const broken = failed === round

  const track = (channel: 'native_share' | 'download') =>
    void trackClientEvent('share_card_created', { format, channel }, isStandalone()).catch(() => {})
  const download = () => {
    if (!ready) return
    save(ready, ready.name)
    track('download')
    toast.show({ message: t('share.done') })
  }
  const share = async () => {
    if (!ready || busy) return
    setBusy(true)
    try {
      await navigator.share({ files: [ready] })
      track('native_share')
    } catch (error) {
      // Closed again: that is an answer. Anything else: the picture is at least saved.
      if ((error as Error).name !== 'AbortError') download()
    }
    setBusy(false)
  }

  const { width, height } = PIXELS[format]
  return createPortal(
    <Sheet
      {...sheet}
      size="tall"
      // At 320 px each word has its own line: only very large text needs the hyphens that a sheet gives its title there
      title={<span className="@min-[16rem]:hyphens-manual">{t('shareCard')}</span>}
      footer={
        // A low window (a phone on its side): one below the other they would leave a strip for the picture
        <div className="flex flex-col gap-2 [@media(max-height:30rem)]:@min-[24rem]:flex-row">
          {broken ? (
            <Button block onClick={() => setAttempt((n) => n + 1)} data-testid="share-retry">
              {tUi('retry')}
            </Button>
          ) : (
            <Button
              block
              loading={!ready && slow === round}
              onClick={shares ? share : download}
              data-testid="share-send"
            >
              {t(shares ? 'share.send' : 'share.download')}
            </Button>
          )}
          {shares && !broken && (
            <Button variant="soft" size="md" block onClick={download} data-testid="share-download">
              {t('share.download')}
            </Button>
          )}
          <Button variant="ghost" block onClick={sheet.onClose} data-testid="share-close">
            {tUi('close')}
          </Button>
        </div>
      }
      data-testid="share-sheet"
    >
      <div className="flex flex-col gap-4">
        <SegmentedControl
          semantics="radio"
          aria-label={t('shareCard')}
          options={[
            { value: 'story', label: t('share.story'), testId: 'share-story' },
            { value: 'post', label: t('share.post'), testId: 'share-post' },
          ]}
          value={format}
          onChange={(value) => setFormat(value as ShareFormat)}
        />
        {/* One height for both, so nothing jumps; on a phone the school below it is still in sight */}
        <div
          className="flex h-[30dvh] max-h-80 items-center justify-center"
          data-testid="share-preview"
          data-ready={ready !== null}
        >
          {broken ? (
            <Notice tone="danger" live="alert">
              {t('share.failed')}
            </Notice>
          ) : picture ? (
            // eslint-disable-next-line @next/next/no-img-element -- drawn on this device
            <img
              src={picture.url}
              alt={[
                `${t('share.preview')}:`,
                ...[shown.name, shown.school, shown.term, shown.headline].filter(Boolean),
                ...words.numbers.map((one) => `${one.label} ${one.value}`),
              ].join(' ')}
              width={width}
              height={height}
              className="h-auto max-h-full w-auto max-w-full rounded-option"
            />
          ) : (
            <Skeleton variant="card" cardHeight={320} className="max-h-full w-45" />
          )}
        </div>
        {words.school && (
          <div>
            <ListRow
              label={t('share.showSchool')}
              sublabel={words.school}
              trailing="toggle"
              trailingContent={
                <Toggle checked={withSchool} onCheckedChange={setWithSchool} data-testid="share-school" />
              }
            />
          </div>
        )}
        <p className="text-small text-muted">{t('share.note')}</p>
      </div>
    </Sheet>,
    document.body,
  )
}
