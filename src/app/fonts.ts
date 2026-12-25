// src/app/fonts.ts  (stack research §1.7)
import { Inter } from 'next/font/google'
export const inter = Inter({ subsets: ['latin', 'cyrillic', 'cyrillic-ext'], display: 'swap', variable: '--font-inter' })
// root layout: <html lang={locale} className={inter.variable}>
