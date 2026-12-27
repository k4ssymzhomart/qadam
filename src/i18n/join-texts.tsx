'use client'
import { NextIntlClientProvider, useLocale, useMessages } from 'next-intl'
import { useMemo, type ReactNode } from 'react'
import { joinTexts, type Texts } from './pick-texts'

/** The browser's half of MoreTexts: a provider inside another one replaces its messages, so the outer ones are joined in. */
export function JoinTexts({ more, children }: { more: Texts; children: ReactNode }) {
  const outer = useMessages() as Texts
  const messages = useMemo(() => joinTexts(outer, more), [outer, more])
  return (
    <NextIntlClientProvider locale={useLocale()} messages={messages}>
      {children}
    </NextIntlClientProvider>
  )
}
