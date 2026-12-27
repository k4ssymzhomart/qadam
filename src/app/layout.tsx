import type { Metadata, Viewport } from 'next'
import { NextIntlClientProvider } from 'next-intl'
import { getLocale, getMessages, getTranslations } from 'next-intl/server'
import { HydrationMark } from '@/components/pwa/hydration-mark'
import { InstallProvider } from '@/components/pwa/install-provider'
import { QuietArt } from '@/components/pwa/quiet-art'
import { RegisterSW } from '@/components/pwa/register-sw'
import { brand } from '@/config/brand'
import { sharedTexts } from '@/i18n/client-namespaces'
import { pickTexts, type Texts } from '@/i18n/pick-texts'
import { inter } from './fonts'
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
    applicationName: brand.name,
    title: brand.name,
    description: t('lead'),
    icons: {
      icon: [
        { url: '/icons/favicon.svg', type: 'image/svg+xml' },
        { url: '/icons/favicon-48.png', sizes: '48x48', type: 'image/png' },
      ],
      apple: [{ url: '/icons/apple-touch-icon-180.png', sizes: '180x180', type: 'image/png' }],
    },
    // Light iOS status bar; violet heroes start below it (docs/02 §3.4, docs/03 §11.1)
    appleWebApp: { capable: true, title: brand.name, statusBarStyle: 'default' },
    // docs/03 §18.6: noindex by default; `/`, `/privacy` and `/terms` override it
    robots: { index: false, follow: false, nocache: true, googleBot: { index: false, follow: false } },
  }
}

export default async function RootLayout({ children }: LayoutProps<'/'>) {
  const locale = await getLocale()
  const messages = pickTexts((await getMessages()) as Texts, sharedTexts)
  return (
    <html lang={locale} className={inter.variable}>
      {/* A word longer than the screen (a name, Kazakh, 200 % text) breaks instead of widening the page */}
      <body className="wrap-break-word">
        <NextIntlClientProvider messages={messages}>
          <InstallProvider>{children}</InstallProvider>
        </NextIntlClientProvider>
        <QuietArt />
        <RegisterSW />
        <HydrationMark />
      </body>
    </html>
  )
}
