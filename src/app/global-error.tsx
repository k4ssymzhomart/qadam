'use client'
// Replaces the root layout when it fails, so next-intl is unavailable here: the only hard-coded copy besides
// public/offline.html (P1 §6.6; allowlisted in tests/unit/boundaries.test.ts).
import { useErrorReport } from '@/features/analytics/use-error-report'
import { inter } from './fonts'
import './globals.css'

export default function GlobalError({ error, retry }: { error: unknown; retry: () => void }) {
  useErrorReport(error)
  return (
    <html lang="ru" className={inter.variable}>
      <body>
        <main
          id="main"
          className="mx-auto flex min-h-dvh max-w-column flex-col items-center justify-center gap-6 px-page text-center"
        >
          <h1 className="text-heading">
            Что-то пошло не так. <span lang="kk">Бірдеңе дұрыс болмады.</span>{' '}
            <span lang="en">Something went wrong.</span>
          </h1>
          <button
            type="button"
            onClick={retry}
            data-variant="ink"
            className="inline-flex min-h-14 items-center justify-center rounded-pill bg-ink px-6 text-body-strong text-white hover:bg-ink-hover"
          >
            Повторить · <span lang="kk">Қайталау</span> · <span lang="en">Try again</span>
          </button>
        </main>
      </body>
    </html>
  )
}
