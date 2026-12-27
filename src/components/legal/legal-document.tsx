import { getTranslations } from 'next-intl/server'
import { brand } from '@/config/brand'
import { PRIVACY_VERSION } from '@/config/legal'

// Legal drafts (P1 §6.6): the copy lives in messages under legal.policy.* and legal.terms.*, a namespace of its own that
// no list of texts for the browser names (17 KB): only the server draws it. A section body is paragraphs separated by a
// blank line, and a block whose lines all start with "- " is a bulleted list.
const POLICY_SECTIONS = [
  'responsible',
  'stored',
  'whoSees',
  'never',
  'retention',
  'controls',
  'location',
  'contact',
] as const
const TERMS_SECTIONS = ['audience', 'account', 'rules', 'verification', 'publication', 'pilot', 'changes'] as const
const TABLE_ROWS = [
  'legalName',
  'displayName',
  'pseudonym',
  'grade',
  'school',
  'contacts',
  'marks',
  'hours',
  'certificates',
  'worksInReview',
] as const
const TABLE_COLUMNS = ['guest', 'school', 'committee'] as const

function Body({ text }: { text: string }) {
  return text.split(/\n\s*\n/).map((block, i) => {
    const lines = block
      .split('\n')
      .map((l) => l.trim())
      .filter(Boolean)
    if (lines.length > 0 && lines.every((l) => l.startsWith('- '))) {
      return (
        <ul key={i} className="flex list-disc flex-col gap-2 pl-5">
          {lines.map((l, j) => (
            <li key={j}>{l.slice(2)}</li>
          ))}
        </ul>
      )
    }
    return <p key={i}>{lines.join(' ')}</p>
  })
}

export async function LegalDocument({ doc }: { doc: 'policy' | 'terms' }) {
  const t = await getTranslations(`legal.${doc}`)
  const tTable = await getTranslations('legal.policy.table')
  const values = { brand: brand.name, version: PRIVACY_VERSION }
  const sections: readonly string[] = doc === 'policy' ? POLICY_SECTIONS : TERMS_SECTIONS
  // Section ids come from the fixed lists above; the keys exist in every locale (pnpm i18n:check).
  const tx = t as unknown as (key: string, v?: Record<string, string>) => string
  const tt = tTable as unknown as (key: string, v?: Record<string, string>) => string

  return (
    <article className="mx-auto flex w-full max-w-reading flex-col gap-8 px-page py-10 text-body md:px-0 lg:py-16">
      <header className="@container flex flex-col gap-3">
        {/* 22rem: «конфиденциальности» fits no line that is shorter */}
        <h1 className="text-title @max-[22rem]:hyphens-auto lg:text-title-xl">{tx('title', values)}</h1>
        <p className="text-lead text-muted">{tx('lead', values)}</p>
        <p className="text-small text-muted" data-testid="legal-version">
          {tx('version', values)}
        </p>
      </header>
      {sections.map((id) => (
        <section key={id} aria-labelledby={`legal-${id}`} className="flex flex-col gap-3">
          <h2 id={`legal-${id}`} className="text-heading">
            {tx(`sections.${id}.title`, values)}
          </h2>
          <Body text={tx(`sections.${id}.body`, values)} />
          {doc === 'policy' && id === 'whoSees' && (
            // Wider than a phone: with the focus on it the arrow keys scroll it (WebKit does not do that by itself)
            <div
              tabIndex={0}
              role="region"
              aria-label={tt('caption', values)}
              className="-mx-page overflow-x-auto px-page focus-visible:-outline-offset-2 md:mx-0 md:px-0"
            >
              <table
                data-testid="privacy-who-sees"
                className="w-full min-w-[34rem] border-collapse text-left text-label"
              >
                <caption className="pb-3 text-left text-small text-muted">{tt('caption', values)}</caption>
                <thead>
                  <tr className="border-b border-line">
                    <th scope="col" className="py-3 pr-4 text-small-strong text-muted">
                      {tt('columns.item', values)}
                    </th>
                    {TABLE_COLUMNS.map((c) => (
                      <th key={c} scope="col" className="py-3 pr-4 text-small-strong text-muted">
                        {tt(`columns.${c}`, values)}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {TABLE_ROWS.map((row) => (
                    <tr key={row} className="border-b border-line align-top">
                      <th scope="row" className="py-3 pr-4 font-semibold">
                        {tt(`rows.${row}.label`, values)}
                      </th>
                      {TABLE_COLUMNS.map((c) => (
                        <td key={c} className="py-3 pr-4">
                          {tt(`rows.${row}.${c}`, values)}
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      ))}
    </article>
  )
}
