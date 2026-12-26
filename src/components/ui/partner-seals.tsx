import { useTranslations } from 'next-intl'
import type { ComponentPropsWithoutRef } from 'react'
import { cn } from '@/lib/cn'
import { FallbackImage } from './fallback-image'
import { Tag } from './tag'

type Own = {
  partners: readonly { name: string; sealUrl?: string | null }[]
  /** What the row stands on (docs/02 §3.6) */
  tone?: 'onWhite' | 'onViolet'
  /** Height of the seals */
  size?: 24 | 32 | 48
  className?: string
}
type PartnerSealsProps = Own & Omit<ComponentPropsWithoutRef<'ul'>, keyof Own | 'children'>

const HEIGHT = { 24: 'h-6', 32: 'h-8', 48: 'h-12' } as const

/** Seals are PNG or JPEG. A JPEG has no transparency: the white filter would leave a white box. */
const isPng = (url: string) => /\.png$/i.test(url.split(/[?#]/)[0]!)

/** The partners' seals in a row, white on violet; a partner without a seal that fits or loads shows its name (docs/02 §5.6.17). */
export function PartnerSeals({ partners, tone = 'onWhite', size = 32, className, ...rest }: PartnerSealsProps) {
  const t = useTranslations('ui')
  const violet = tone === 'onViolet'
  if (partners.length === 0) return null
  return (
    <ul className={cn('flex flex-wrap items-center gap-4', className)} {...rest}>
      {partners.map(({ name, sealUrl }) => {
        const tag = <Tag tone={violet ? 'onViolet' : 'quiet'} label={name} />
        return (
          <li key={name} className="flex max-w-full">
            {sealUrl && (!violet || isPng(sealUrl)) ? (
              <FallbackImage
                src={sealUrl}
                alt={t('partnerSeal', { name })}
                className={cn('w-auto max-w-full object-contain', HEIGHT[size], violet && 'brightness-0 invert')}
              >
                {tag}
              </FallbackImage>
            ) : (
              tag
            )}
          </li>
        )
      })}
    </ul>
  )
}
