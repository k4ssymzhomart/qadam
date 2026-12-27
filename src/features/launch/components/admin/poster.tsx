import { useTranslations } from 'next-intl'
import { QrSvg } from '@/components/qr/qr-svg'
import { Logo } from '@/components/ui/logo'
import { PartnerSeals } from '@/components/ui/partner-seals'
import type { Presenter } from '../../types'
import { PrintButton } from './print-button'
import type { PresenterWords } from './presenter-words'
import { TypedAddress } from './typed-address'

/** One sheet without margins of the browser, which would print an address and a date there */
const PAPER = '@page { size: A4 portrait; margin: 0 }'

/** The poster for the wall (P6-S6): ink on white, so that the printer of any school manages it. */
export function Poster({ presenter, words }: { presenter: Presenter; words: PresenterWords }) {
  const t = useTranslations('launch.screen')
  return (
    <div className="flex min-h-dvh flex-col items-center gap-6 bg-mist py-6 print:min-h-0 print:bg-white print:py-0">
      <style>{PAPER}</style>
      <PrintButton />
      <article
        className="flex w-full max-w-[210mm] shrink-0 flex-col items-center gap-6 bg-white p-6 text-center md:aspect-[210/297] md:p-12 print:h-[297mm] print:w-[210mm]"
        data-testid="campaign-poster"
      >
        <div className="flex w-full flex-wrap items-center justify-between gap-6">
          <Logo size="lg" />
          <PartnerSeals partners={presenter.partners} size={48} />
        </div>
        <div className="flex flex-col gap-3">
          <h1 className="text-title-l text-balance md:text-title-xl">{words.headline.open}</h1>
          <p lang={words.second.locale} className="text-heading text-balance text-muted md:text-title">
            {words.second.headline.open}
          </p>
        </div>
        {/*
          On the sheet it takes the room that the words leave, so that everything stays on one page. On a phone there is no
          such height, and a container that has only a least height measures 0: there it is as high as it is wide.
        */}
        <div className="@container-size -my-4 flex aspect-square w-full items-center justify-center md:aspect-auto md:min-h-0 md:flex-1 print:aspect-auto print:min-h-0 print:flex-1">
          <QrSvg
            svg={presenter.posterQrSvg}
            alt={t('qrAlt')}
            className="size-[min(100cqw,100cqh)]"
            data-testid="poster-qr"
          />
        </div>
        <div className="flex flex-col gap-2">
          <p className="text-heading">{t('cameraHint')}</p>
          <p className="text-lead text-muted">{t('urlHint')}</p>
          <p className="text-title">
            <TypedAddress address={presenter.address} />
          </p>
        </div>
        <div className="flex flex-col gap-1">
          <p className="text-lead">{words.sub.open}</p>
          <p className="text-lead text-muted">{words.footerOnPaper}</p>
        </div>
      </article>
    </div>
  )
}
