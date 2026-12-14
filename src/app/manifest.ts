// docs/03 §11.1 shape, docs/02 §3.4 description (= portal.lead), P1 §0.5 item 5: PNG shortcut icons.
import type { MetadataRoute } from 'next'
import ru from '../../messages/ru.json'
import { brand } from '@/config/brand'

export default function manifest(): MetadataRoute.Manifest {
  return {
    id: '/',
    name: brand.name,
    short_name: brand.name,
    lang: 'ru',
    dir: 'ltr',
    description: ru.portal.lead,
    start_url: '/',
    scope: '/',
    display: 'standalone',
    background_color: '#5B52FF', // violet splash behind the white-steps icon
    theme_color: '#FFFFFF', // light status bar on every screen
    icons: [
      { src: '/icons/icon-192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
      { src: '/icons/icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
      { src: '/icons/icon-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
    ],
    shortcuts: [
      // research ruling: a «Сканер» shortcut; people without a live grant land on the no-access result
      {
        name: 'Мой QR',
        short_name: 'Мой QR',
        url: '/me/qr',
        icons: [{ src: '/icons/icon-192.png', sizes: '192x192', type: 'image/png' }],
      },
      {
        name: 'Сканер',
        short_name: 'Сканер',
        url: '/scan',
        icons: [{ src: '/icons/icon-192.png', sizes: '192x192', type: 'image/png' }],
      },
    ],
  }
}
