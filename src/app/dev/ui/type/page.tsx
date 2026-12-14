// The full type scale and the Kazakh glyph check (P1-S3, docs/02 §2.5: weights 400, 500, 600, 700).
const SCALE = [
  ['text-display-xl', 'Display XL · 72/76'],
  ['text-title-xl', 'Title XL · 48/52'],
  ['text-title-l', 'Title L · 40/44'],
  ['text-title', 'Title · 32/36'],
  ['text-heading', 'Heading · 22/28'],
  ['text-lead', 'Lead · 20/28'],
  ['text-body-strong', 'Body Strong · 17/24'],
  ['text-body', 'Body · 17/24'],
  ['text-label', 'Label · 15/20'],
  ['text-small-strong', 'Small Strong · 13/18'],
  ['text-small', 'Small · 13/18'],
  ['text-tab', 'Tab · 11/14'],
] as const

const WEIGHTS = [
  ['font-normal', '400'],
  ['font-medium', '500'],
  ['font-semibold', '600'],
  ['font-bold', '700'],
] as const

const KAZAKH = 'Әә Ғғ Ққ Ңң Өө Ұұ Үү Һһ Іі ₸ №'

export default function TypePage() {
  return (
    <main id="main" className="flex flex-col gap-10 px-page py-8 lg:px-page-lg">
      <h1 className="text-title">Шрифт Inter</h1>
      <section data-testid="type-kk-glyphs" className="flex flex-col gap-3">
        <h2 className="text-heading">Казахские буквы</h2>
        {WEIGHTS.map(([cls, weight]) => (
          <p key={weight} className={`text-title ${cls}`} lang="kk">
            {KAZAKH} <span className="text-small text-muted">{weight}</span>
          </p>
        ))}
      </section>
      <section className="flex flex-col gap-4">
        <h2 className="text-heading">Шкала</h2>
        {SCALE.map(([cls, label]) => (
          <div key={cls} className="flex flex-col gap-1 border-b border-line pb-4">
            <span className="text-small text-muted">
              {cls} · {label}
            </span>
            <span className={cls}>Каждый шаг — в портфолио. Әр қадамың — портфолиоңда.</span>
          </div>
        ))}
      </section>
    </main>
  )
}
