import { useTranslations } from 'next-intl'
import { Art } from '@/components/ui/art'
import { VisuallyHidden } from '@/components/ui/visually-hidden'
import type { Medal, MedalKey } from '@/features/profile/medals'
import { cn } from '@/lib/cn'

/**
 * Reached medals in colour, the others faint, and the next one said as a plain fact (docs/02 §5.6.16, P7-S13). Only the
 * student sees it: never for a public page, a teacher or a committee [N9].
 */
export function MedalGrid({ medals, next }: { medals: Medal[]; next: MedalKey | null }) {
  const t = useTranslations('home')
  return (
    <div className="@container">
      {/* 18rem: a phone of 320 px. 15rem: only text at 200 % is that narrow, the name then stands beside its medal */}
      <ul
        className="grid grid-cols-3 gap-3 @min-[50rem]:grid-cols-5 @max-[18rem]:grid-cols-2 @max-[15rem]:grid-cols-1"
        data-testid="medals"
      >
        {medals.map(({ key, art, earned }) => {
          const name = t(`medal.${key}`)
          return (
            <li
              key={key}
              className={cn(
                // little at the sides: on a phone of 360 px «Отправлено» needs all of it
                'flex flex-col items-center gap-2 rounded-option bg-mist px-1.5 py-3 text-center',
                '@max-[15rem]:flex-row @max-[15rem]:gap-3 @max-[15rem]:px-3 @max-[15rem]:text-left',
                '@max-[8rem]:flex-col @max-[8rem]:text-center',
              )}
              data-testid="medal"
              data-key={key}
              data-earned={earned}
            >
              <Art name={art} size={64} off={!earned} />
              <span
                className={cn(
                  'w-full min-w-0 text-small-strong wrap-anywhere @max-[15rem]:hyphens-auto',
                  !earned && 'text-muted',
                )}
              >
                {earned ? (
                  name
                ) : key === next ? (
                  t('medalNext', { name })
                ) : (
                  <>
                    <span aria-hidden="true">{name}</span>
                    <VisuallyHidden>{t('medalLocked', { name })}</VisuallyHidden>
                  </>
                )}
              </span>
            </li>
          )
        })}
      </ul>
    </div>
  )
}
