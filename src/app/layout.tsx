import type { Metadata, Viewport } from 'next'
import { NextIntlClientProvider } from 'next-intl'
import { getLocale, getMessages, getTranslations } from 'next-intl/server'
import { clientNamespaces } from '@/i18n/client-namespaces'
import './globals.css'

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  viewportFit: 'cover',
  themeColor: '#FFFFFF',
  colorScheme: 'light',
}

// Only generateMetadata(): Next forbids a `metadata` const beside it in one segment (P1 §0.5 item 8).
export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('portal')
  return {
    description: t('lead'),
    // docs/03 §18.6: noindex by default; `/`, `/privacy` and `/terms` override it
    robots: { index: false, follow: false, nocache: true, googleBot: { index: false, follow: false } },
  }
}

export default async function RootLayout({ children }: LayoutProps<'/'>) {
  const locale = await getLocale()
  const messages = await getMessages()
  const clientMessages = Object.fromEntries(clientNamespaces.map((ns) => [ns, messages[ns]]))
  return (
    <html lang={locale}>
      <body>
        <NextIntlClientProvider messages={clientMessages}>{children}</NextIntlClientProvider>
      </body>
    </html>
  )
}
