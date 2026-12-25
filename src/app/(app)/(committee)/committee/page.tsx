import type { Metadata } from 'next'
import { getTranslations } from 'next-intl/server'
import { PicturePage } from '@/components/shell/picture-page'
import { brand } from '@/config/brand'

export async function generateMetadata(): Promise<Metadata> {
  return { title: `${(await getTranslations('nav'))('search')} · ${brand.name}` }
}

/** The committee's first tab. P5 puts the student search here; until then it repeats what the committee will see. */
export default async function CommitteePage() {
  const [t, tNav] = await Promise.all([getTranslations('onboarding.committee'), getTranslations('nav')])
  return (
    <PicturePage art="search-speech" title={tNav('search')} data-testid="committee-home">
      <h1 className="text-title">{t('factTitle')}</h1>
      <ul className="flex flex-col gap-3 text-body">
        <li>{t('fact1')}</li>
        <li>{t('fact2')}</li>
        <li>{t('fact3')}</li>
      </ul>
    </PicturePage>
  )
}
