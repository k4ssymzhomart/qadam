import { getTranslations } from 'next-intl/server'

// Temporary until the portal (P1 §6.2) replaces it in src/app/(public)/page.tsx.
export default async function Page() {
  const t = await getTranslations('portal')
  return (
    <main id="main">
      <h1>{t('headline')}</h1>
      <p>{t('lead')}</p>
    </main>
  )
}
