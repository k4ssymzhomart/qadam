import { act, fireEvent, screen, within } from '@testing-library/react'
import { readdirSync, readFileSync } from 'node:fs'
import { createTranslator, NextIntlClientProvider } from 'next-intl'
import type { ComponentProps } from 'react'
import { renderToString } from 'react-dom/server'
import { afterEach, beforeEach, describe, expect, expectTypeOf, it, vi } from 'vitest'
import { PortfolioView } from '@/components/committee/portfolio-view'
import { ToastProvider } from '@/components/ui/toast'
import type { Portfolio, PortfolioCertificate, PortfolioWork } from '@/features/committee/types'
import en from '../../../messages/en.json'
import kk from '../../../messages/kk.json'
import ru from '../../../messages/ru.json'
import { renderWithIntl } from '../render'

// docs/02 §7.22 [F1.3], P5-S9: one view for the committee and for the student. A mark never gets into it (R6).
const router = { back: vi.fn(), push: vi.fn() }
vi.mock('next/navigation', () => ({ useRouter: () => router, usePathname: () => '/committee/students/s1' }))

const t = ru.committee
const say = createTranslator({ locale: 'ru', messages: ru })
const work = (id: string, more: Partial<PortfolioWork> = {}): PortfolioWork => ({
  id,
  title: `Работа ${id}`,
  summary: 'Пробы в пяти точках.',
  subject: 'Биология',
  reviewer: 'Гульнара С.',
  reviewedOn: '14 декабря 2026 г.',
  defendedOn: null,
  team: false,
  files: [],
  links: [],
  ...more,
})
const certificate: PortfolioCertificate = {
  code: 'QDM-7K2M-94XQ',
  kind: 'project_defense',
  title: 'Качество воды',
  issuedOn: '18 декабря 2026 г.',
  hours: null,
}
const portfolio: Portfolio = {
  id: 's1',
  fullName: 'Серикова Аружан Маратовна',
  avatar: 'compass',
  grade: '10 класс',
  school: 'BINOM School',
  bio: 'Изучаю реки.',
  skills: ['Python'],
  interests: ['Экология'],
  research: [
    work('r1', {
      defendedOn: '18 декабря 2026 г.',
      files: [{ id: 'f1', position: 1, name: 'Отчёт.pdf', kind: 'pdf', sizeLabel: '2,4 МБ', thumbUrl: null }],
    }),
  ],
  projects: [work('p1', { team: true, reviewer: null, files: null })],
  certificates: [certificate],
  hours: {
    total: 46.5,
    actions: 11,
    since: 'сентября 2026 г.',
    rows: [
      { title: 'Субботник', date: '12 декабря', hours: 2.5 },
      { title: null, date: null, hours: 3 },
    ],
  },
}
const NOTHING: Portfolio = {
  ...portfolio,
  bio: null,
  skills: [],
  interests: [],
  research: [],
  projects: [],
  certificates: [],
  hours: { total: 0, actions: 0, since: null, rows: [] },
}

const getFileUrl = vi.fn(async () => ({ ok: false as const, error: { key: 'errors.forbidden' as const } }))
const star = vi.fn(async ({ on }: { on: boolean }) => ({ ok: true as const, data: { on } }))
type Props = ComponentProps<typeof PortfolioView>
const committee = (of = portfolio): Props => ({
  mode: 'committee',
  portfolio: of,
  getFileUrl,
  saved: false,
  star,
  check: ({ code, title }) => <button data-testid="check">{`${code} ${title}`}</button>,
  download: <button data-variant="ink">Скачать PDF</button>,
})
const preview = (of = portfolio): Props => ({ mode: 'preview', portfolio: of, getFileUrl })
const show = (props: Props) =>
  renderWithIntl(
    <ToastProvider>
      <PortfolioView {...props} />
    </ToastProvider>,
  )
const headings = () => screen.getAllByRole('heading', { level: 2 }).map((h) => h.textContent)
const SECTIONS = [
  t.sections.about,
  ru.profile.skills,
  t.sections.interests,
  t.sections.research,
  t.sections.projects,
  t.sections.certificates,
  t.sections.volunteering,
]

beforeEach(() => vi.clearAllMocks())
afterEach(() => vi.restoreAllMocks())

describe('PortfolioView: no mark, ever (R6)', () => {
  it('the shapes have no field for one, and the view takes no other', () => {
    expectTypeOf<keyof Props>().toEqualTypeOf<'mode' | 'portfolio' | 'getFileUrl'>() // what both modes have
    expectTypeOf<keyof Extract<Props, { mode: 'committee' }>>().toEqualTypeOf<
      'mode' | 'portfolio' | 'getFileUrl' | 'saved' | 'star' | 'check' | 'download'
    >()
    expectTypeOf<keyof Extract<Props, { mode: 'preview' }>>().toEqualTypeOf<'mode' | 'portfolio' | 'getFileUrl'>()
    expectTypeOf<keyof PortfolioWork>().toEqualTypeOf<
      'id' | 'title' | 'summary' | 'subject' | 'reviewer' | 'reviewedOn' | 'defendedOn' | 'team' | 'files' | 'links'
    >()
    expectTypeOf<keyof PortfolioCertificate>().toEqualTypeOf<'code' | 'kind' | 'title' | 'issuedOn' | 'hours'>()
    // Words only («10 класс»), so the number of a mark does not fit in either
    expectTypeOf<Portfolio['grade']>().toEqualTypeOf<string | null>()
  })

  it('one that came along by mistake is not shown, in no language', () => {
    const smuggled = {
      grade: 4.7391,
      last_grade: 4.7392,
      lastGrade: 4.7393,
      mark: 4.7394,
      comment: 'Слабый вывод 4.7395',
    }
    const work = (one: PortfolioWork) => ({ ...one, ...smuggled })
    const spoiled = {
      ...portfolio,
      last_grade: 4.7396,
      research: portfolio.research.map(work),
      projects: portfolio.projects.map(work),
      certificates: [{ ...certificate, ...smuggled }],
      hours: { ...portfolio.hours, ...smuggled },
    }
    const languages = [
      ['ru', ru],
      ['kk', kk],
      ['en', en],
    ] as const
    for (const [locale, messages] of languages) {
      for (const props of [committee(spoiled), preview(spoiled)]) {
        const html = renderToString(
          <NextIntlClientProvider locale={locale} messages={messages} timeZone="Asia/Almaty">
            <ToastProvider>
              <PortfolioView {...props} />
            </ToastProvider>
          </NextIntlClientProvider>,
        )
        expect(html).toContain('QDM-7K2M-94XQ')
        expect(html).not.toMatch(/4[.,]739|Слабый/)
        expect(html).not.toContain(messages.teacher.review.mark)
      }
    }
  })

  it('no file of it knows the word', () => {
    const folder = 'src/components/committee'
    for (const name of readdirSync(folder)) {
      const code = readFileSync(`${folder}/${name}`, 'utf8').replace(/\/\*[\s\S]*?\*\/|\/\/.*/g, '')
      expect(code, name).not.toMatch(/\bmarks?\b|last_?grade|features\/reviews|teacher\.review/i)
    }
  })
})

describe('PortfolioView: the same for both', () => {
  it.each([
    ['committee', committee()],
    ['preview', preview()],
  ])('%s: what the student says first, then what the school has confirmed', (_, props) => {
    show(props)
    expect(headings()).toEqual(SECTIONS)
    expect(screen.getAllByTestId('portfolio-legal-name').map((e) => e.textContent)).toEqual([portfolio.fullName])
    expect(screen.getByText('10 класс · BINOM School')).toBeTruthy()
    expect(screen.getByText(t.allVerified)).toBeTruthy()
    expect(screen.getByText(t.contactsNote)).toBeTruthy()
    expect(screen.getAllByRole('term').map((e) => `${e.textContent} ${e.nextSibling?.textContent}`)).toEqual([
      `${t.sections.projects} 1`,
      `${t.sections.research} 1`,
      `${t.filter.hours} 46,5`,
      `${t.sections.certificates} 1`,
    ])
  })

  it('a work says who has read it and when, whether it was defended and that a team made it', () => {
    show(preview())
    const [research, project] = screen.getAllByTestId('portfolio-work')
    expect(research!.dataset.id).toBe('r1')
    const signed = say('committee.verifiedBy', {
      name: 'Гульнара С.',
      school: 'BINOM School',
      date: '14 декабря 2026 г.',
    })
    expect(within(research!).getByText(signed)).toBeTruthy()
    expect(research!.textContent).toContain(say('projects.defendedOn', { date: '18 декабря 2026 г.' }))
    // The teacher has left the school: nobody is named
    expect(project!.textContent).toContain(
      say('committee.verifiedByNoName', { school: 'BINOM School', date: '14 декабря 2026 г.' }),
    )
    expect(project!.textContent).toContain(t.teamWork)
  })

  it.each([
    ['none', []],
    ['some that this viewer may not open', null],
  ])('files: %s, so there is no list', (_, files) => {
    show(committee({ ...portfolio, research: [], projects: [work('p1', { files })] }))
    expect(within(screen.getByTestId('portfolio-work')).queryByRole('list')).toBeNull()
  })

  it('files: every opening asks for its address', async () => {
    show(committee())
    const [research] = screen.getAllByTestId('portfolio-work')
    const [file] = within(research!).getAllByTestId('portfolio-file')
    expect(file!.dataset.id).toBe('f1')
    await act(async () => void fireEvent.click(within(file!).getByRole('button')))
    await screen.findByTestId('file-preview')
    expect(getFileUrl).toHaveBeenCalledExactlyOnceWith({ workId: 'r1', fileId: 'f1', download: false })
  })

  it('a video of a public work opens in a new tab, and nothing of the page goes with it', () => {
    const link = { url: 'https://youtu.be/abc', label: 'youtu.be', kind: 'video' as const }
    show(committee({ ...portfolio, research: [], projects: [work('p1', { files: null, links: [link] })] }))
    const row = screen.getByTestId('portfolio-link')
    const open = within(row).getByRole('link')
    expect(open.getAttribute('href')).toBe(link.url)
    expect(open.getAttribute('target')).toBe('_blank')
    expect(open.getAttribute('rel')).toBe('noopener noreferrer nofollow ugc')
    expect(screen.queryByText(t.linksForSchool)).toBeNull()
  })

  it.each(['committee', 'preview'] as const)('links that only the school opens are named (%s)', (mode) => {
    const some = { ...portfolio, research: [], projects: [work('p1', { links: 'school' })] }
    show(mode === 'committee' ? committee(some) : preview(some))
    expect(screen.getByTestId('portfolio-work').textContent).toContain(t.linksForSchool)
    expect(screen.queryByTestId('portfolio-link')).toBeNull()
  })

  it('certificates and hours; an action without a title has a neutral word', () => {
    show(preview())
    const row = screen.getByTestId('portfolio-certificate')
    expect(row.textContent).toContain('QDM-7K2M-94XQ')
    expect(row.textContent).toContain(ru.certificates.kind.project_defense)
    expect(row.textContent).toContain(ru.certificates.status.issued)
    expect(screen.getByTestId('portfolio-hours').textContent).toBe(
      say('committee.volunteerSummary', { hours: '46,5', n: 11, month: 'сентября 2026 г.' }),
    )
    const rows = screen.getAllByTestId('portfolio-hours-row').map((e) => e.textContent)
    expect(rows[0]).toContain('Субботник')
    expect(rows[0]).toContain('2,5')
    expect(rows[1]).toContain(ru.home.hours.untitled)
  })
})

describe('PortfolioView: what differs', () => {
  it('the committee can check every certificate; the student only sees the rows', () => {
    const two = [certificate, { ...certificate, code: 'QDM-1111-2222', title: 'Субботник' }]
    const { unmount } = show(committee({ ...portfolio, certificates: two }))
    const rows = screen.getAllByTestId('portfolio-certificate')
    expect(rows.map((row) => within(row).getByTestId('check').textContent)).toEqual([
      'QDM-7K2M-94XQ Качество воды',
      'QDM-1111-2222 Субботник',
    ])
    unmount()
    show(preview({ ...portfolio, certificates: two }))
    expect(screen.getAllByTestId('portfolio-certificate')).toHaveLength(2)
    expect(screen.queryByTestId('check')).toBeNull()
  })

  it('the committee has the name as the title of the page, the star and one ink button', async () => {
    show(committee())
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe(portfolio.fullName)
    const button = screen.getByTestId('portfolio-shortlist')
    expect(button.textContent).toBe(t.shortlistAdd)
    expect(button.hasAttribute('aria-pressed')).toBe(false) // its words change, so it is no switch
    await act(async () => void fireEvent.click(button))
    expect(star).toHaveBeenCalledExactlyOnceWith({ studentId: 's1', on: true })
    expect(button.textContent).toBe(t.shortlistRemove)
    expect(document.querySelectorAll('[data-variant=ink]')).toHaveLength(1)
  })

  it('back goes where the committee came from, or to the search', () => {
    show(committee())
    const back = screen.getAllByRole('button', { name: ru.ui.back })[0]!
    fireEvent.click(back)
    expect(router.push).toHaveBeenCalledExactlyOnceWith('/committee')
    vi.stubGlobal('navigation', { canGoBack: true })
    fireEvent.click(back)
    vi.unstubAllGlobals()
    expect(router.back).toHaveBeenCalledOnce()
  })

  it('the student sees no star, no download, no way back and no second title in the sheet', () => {
    show(preview())
    expect(screen.queryByTestId('portfolio-shortlist')).toBeNull()
    expect(screen.queryByRole('heading', { level: 1 })).toBeNull()
    expect(screen.queryByRole('button', { name: ru.ui.back })).toBeNull()
    expect(document.querySelector('[data-variant=ink]')).toBeNull()
    expect(screen.getByTestId('committee-preview')).toBeTruthy()
  })

  it('nothing confirmed yet: nobody claims the opposite, and the student reads what to do', () => {
    const { unmount } = show(committee(NOTHING))
    expect(headings()).toEqual([t.sections.volunteering])
    expect(screen.getByTestId('portfolio-hours').textContent).toBe(t.noHours)
    expect(screen.queryByText(t.allVerified)).toBeNull()
    unmount()

    show(preview(NOTHING))
    expect(screen.queryByText(t.allVerified)).toBeNull()
    expect(screen.queryByTestId('portfolio-hours')).toBeNull()
    expect(screen.getByText(t.preview.empty)).toBeTruthy()
    expect(screen.getByText(t.preview.emptyBody)).toBeTruthy()
  })
})
