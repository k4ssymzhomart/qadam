import type { Metadata } from 'next'
import { cookies } from 'next/headers'
import { notFound } from 'next/navigation'
import { devTexts } from '@/i18n/client-namespaces'
import { MoreTexts } from '@/i18n/more-texts'
import { DevToolbar } from './dev-toolbar'

export const metadata: Metadata = { title: 'Dev · UI', robots: { index: false, follow: false } }

/** Every /dev page answers 404 in production (P1 §0.5 item 7). */
export default async function DevLayout({ children }: LayoutProps<'/dev'>) {
  if (process.env.VERCEL_ENV === 'production') notFound()
  const pseudo = (await cookies()).get('qadam_pseudo')?.value === '1'
  return (
    <MoreTexts names={devTexts}>
      <DevToolbar pseudo={pseudo} />
      {children}
    </MoreTexts>
  )
}
