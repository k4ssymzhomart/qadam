// Files that leave the app (P5) [F5.4]. They hold finished words only: no ids, no contacts, and no field for a mark.
export type ExportFormat = 'pdf' | 'xlsx' | 'csv'
export type ExportOption = { value: ExportFormat; url: string }

/** What `renderPortfolioPdf` draws. Everything is translated and formatted already. */
export type PortfolioDocument = {
  /** Sets the document's language */
  locale: 'ru' | 'kk' | 'en'
  holder: { name: string; gradeLine: string; school: string }
  generatedOn: string
  hours: { yearTotal: string | null; lifetimeTotal: string; rows: { title: string; date: string; hours: string }[] }
  works: { title: string; typeLabel: string; subject: string; reviewedOn: string; defendedLabel?: string }[]
  certificates: { code: string; kindLabel: string; title: string; date: string; verifyUrl: string }[]
  labels: {
    title: string
    hours: string
    works: string
    certificates: string
    /** «Проверить: {url}» */
    verify: (url: string) => string
    /** «Стр. {n} из {total}» */
    page: (n: number, total: number) => string
    empty: string
  }
  /** «Выгружено: …», on every page of what a committee downloads */
  watermark?: string
}
