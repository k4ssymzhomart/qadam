'use client'

import { useState, type ReactNode } from 'react'
import { CERTIFICATE_GRID, CertificateCard, CertificatePicture } from '@/components/certificates/certificate-card'
import { VerifySheet, type VerifyAction } from '@/components/certificates/verify-sheet'
import { PortfolioView } from '@/components/committee/portfolio-view'
import type { ShortlistAction } from '@/components/committee/shortlist-toggle'
import { StudentCard } from '@/components/committee/student-card'
import { Button } from '@/components/ui/button'
import { CodeField } from '@/components/ui/code-field'
import { DataTable, type DataColumn } from '@/components/ui/data-table'
import { EmptyState } from '@/components/ui/empty-state'
import { SegmentedControl } from '@/components/ui/segmented-control'
import { Sheet } from '@/components/ui/sheet'
import { StatTile } from '@/components/ui/stat-tile'
import { Toaster, ToastProvider } from '@/components/ui/toast'
import { FilePreview } from '@/components/works/file-preview'
import { useReviewDraft } from '@/components/works/review-draft'
import type { ReviewMode } from '@/components/works/review-fields'
import { ReviewPanel } from '@/components/works/review-panel'
import type { CertificateItem } from '@/features/certificates/types'
import type { Portfolio, StudentCardItem } from '@/features/committee/types'
import type { ReviewValues } from '@/features/reviews/schemas'
import type { ReviewSaved } from '@/features/reviews/types'
import type { WorkFileItem } from '@/features/works/types'
import type { ActionResult } from '@/lib/errors'
import { useSheet } from '@/lib/use-sheet'
import { GallerySection, OnViolet } from './gallery-section'

// /dev/ui · the cabinets of teachers and committees and the student's own view of them (P5 §6.1). Sample copy is hard-coded
// here only (dev, 404 in production); nothing on this page asks the server.

const soon = () => new Promise((resolve) => setTimeout(resolve, 600))

function Sampler({ name, children }: { name: string; children: ReactNode }) {
  return (
    <div className="flex min-w-0 flex-col gap-2">
      <p className="text-small-strong text-muted">{name}</p>
      {children}
    </div>
  )
}
/** The page behind the cards from 1200 px */
const MIST = 'lg:-mx-6 lg:rounded-sheet lg:bg-mist lg:p-6'

// People -------------------------------------------------------------------------------------------------------------

const STUDENTS: StudentCardItem[] = [
  {
    id: 'aruzhan',
    name: 'Аружан С.',
    avatar: 'compass',
    line: '10 класс · BINOM School, Астана',
    tags: ['Экология', 'Биология', 'Анализ данных', 'Презентации'],
    counts: { projects: 3, research: 2, hours: 46, certificates: 5 },
    saved: true,
    note: null,
  },
  {
    id: 'yerassyl',
    name: 'Нұрсұлтан-Ерасыл Қ.',
    avatar: null,
    line: '11-сынып · Назарбаев Зияткерлік мектебі, Өскемен',
    tags: ['Қоршаған ортаны қорғау', 'Бағдарламалау'],
    counts: { projects: 14, research: 0, hours: 12.5, certificates: 2 },
    saved: false,
    note: 'Спросить школу о защите проекта. Подходит на программу «Экология и устойчивое развитие».',
  },
  {
    id: 'dana',
    name: 'Дана Л.',
    avatar: 'sun',
    line: '10 класс',
    tags: [],
    counts: { hours: 30 },
    saved: false,
    note: null,
  },
]
const star: ShortlistAction = async ({ studentId, on }) => {
  await soon()
  return studentId === 'dana' ? { ok: false, error: { key: 'errors.generic' } } : { ok: true, data: { on } }
}

type StudentRow = StudentCardItem & { counts: Required<StudentCardItem['counts']> }
const ROWS: StudentRow[] = Array.from({ length: 12 }, (_, i) => {
  const one = STUDENTS[i % 2]!
  return {
    ...one,
    id: `${one.id}-${i}`,
    counts: { projects: i, research: i % 3, hours: 46 - i * 2.5, certificates: 5, ...(i < 2 && one.counts) },
  }
})
const COLUMNS: DataColumn<StudentRow>[] = [
  {
    key: 'name',
    header: 'Ученик',
    cell: ({ name, line }) => (
      <>
        <span className="block text-body-strong">{name}</span>
        <span className="block text-small text-muted">{line}</span>
      </>
    ),
    rowHeader: true,
    className: 'min-w-65',
  },
  { key: 'tags', header: 'Направления', cell: ({ tags }) => tags.slice(0, 2).join(', ') },
  { key: 'projects', header: 'Проекты', cell: ({ counts }) => counts.projects, numeric: true },
  { key: 'research', header: 'Ресерчи', cell: ({ counts }) => counts.research, numeric: true },
  { key: 'hours', header: 'Часы', cell: ({ counts }) => counts.hours, numeric: true },
]
const PAGE = 5

function Table() {
  const [state, setState] = useState<'rows' | 'loading' | 'empty'>('rows')
  const [from, setFrom] = useState(0)
  const [chosen, setChosen] = useState<string | null>('yerassyl-1')
  const to = Math.min(from + PAGE, ROWS.length)
  return (
    <DataTable
      caption="Ученики, пример"
      columns={COLUMNS}
      rows={state === 'rows' ? ROWS.slice(from, to) : []}
      rowKey={({ id }) => id}
      rowTestId="gallery-student-row"
      loading={state === 'loading'}
      empty={
        <EmptyState
          size="section"
          art="search-speech"
          title="Ничего не нашлось."
          body="Измените запрос или снимите фильтры."
        />
      }
      selectedKey={chosen}
      onSelect={setChosen}
      toolbar={
        <SegmentedControl
          size="sm"
          semantics="radio"
          aria-label="Состояние"
          value={state}
          onChange={(value) => setState(value as typeof state)}
          options={[
            { value: 'rows', label: 'Строки' },
            { value: 'loading', label: 'Загрузка' },
            { value: 'empty', label: 'Пусто' },
          ]}
        />
      }
      paging={{
        from: from + 1,
        to,
        total: ROWS.length,
        prev: from > 0 ? () => setFrom(from - PAGE) : null,
        next: to < ROWS.length ? () => setFrom(from + PAGE) : null,
      }}
      data-testid="gallery-table"
    />
  )
}

// Certificates -------------------------------------------------------------------------------------------------------

const certificate = (
  code: string,
  kind: CertificateItem['kind'],
  title: string,
  more: Partial<CertificateItem> = {},
): CertificateItem => ({
  id: code,
  code,
  kind,
  title,
  revoked: false,
  hours: null,
  place: null,
  issuedOn: '14 декабря 2026 г.',
  school: 'BINOM School, Астана',
  partners: [],
  ...more,
})
const CERTIFICATES: CertificateItem[] = [
  certificate('QDM-7K2M-94XQ', 'participation', 'Субботник в Ботаническом саду', { hours: 3 }),
  certificate('QDM-1ABC-2DEF', 'volunteer_hours', '50 часов волонтёрства', { hours: 50 }),
  certificate(
    'QDM-Q8WY-5TNR',
    'project_defense',
    'Сарыарқа ауданындағы мектептердің ауызсу сапасын бағалау және жақсарту жолдары',
  ),
  certificate('QDM-9PLM-3KJH', 'hackathon', 'Smart Astana 2026, 1 место'),
  certificate('QDM-4RTY-8BNM', 'award', 'Волонтёр года', { revoked: true }),
]

/** What a committee types on /verify */
function CertificateCode() {
  const [code, setCode] = useState('')
  return <CodeField mask="certificate" label="Код грамоты" value={code} onValueChange={setCode} />
}

// A portfolio --------------------------------------------------------------------------------------------------------

const drawing = (sky: string) =>
  `data:image/svg+xml,${encodeURIComponent(
    `<svg xmlns="http://www.w3.org/2000/svg" width="1600" height="1200" viewBox="0 0 400 300"><rect width="400" height="300" fill="${sky}"/><path d="M0 210l90-70 80 60 90-90 140 100v90H0z" fill="#2f6b3a"/></svg>`,
  )}`
const FILES: WorkFileItem[] = [
  { id: 'pdf', position: 1, name: 'Отчёт_Есиль.pdf', kind: 'pdf', sizeLabel: '2,4 МБ', thumbUrl: null },
  {
    id: 'morning',
    position: 2,
    name: 'Пробы воды утром, пять точек вдоль набережной.jpg',
    kind: 'image',
    sizeLabel: '1,1 МБ',
    thumbUrl: drawing('#9ecbff'),
  },
  { id: 'evening', position: 3, name: 'Пробы вечером.jpg', kind: 'image', sizeLabel: '0,9 МБ', thumbUrl: null },
  { id: 'gone', position: 4, name: 'Не открывается.jpg', kind: 'image', sizeLabel: '0,9 МБ', thumbUrl: null },
  { id: 'xlsx', position: 5, name: 'Таблица измерений.xlsx', kind: 'xlsx', sizeLabel: '18 кБ', thumbUrl: null },
]
const PDF = `%PDF-1.4
1 0 obj<</Type/Catalog/Pages 2 0 R>>endobj
2 0 obj<</Type/Pages/Kids[3 0 R]/Count 1>>endobj
3 0 obj<</Type/Page/Parent 2 0 R/MediaBox[0 0 420 595]>>endobj
trailer<</Root 1 0 R>>`
/** Instead of a signed link of Storage */
async function getUrl(id: string, download: boolean): Promise<ActionResult<{ url: string }>> {
  await soon()
  if (id === 'gone') return { ok: false, error: { key: 'errors.generic' } }
  if (download) return { ok: true, data: { url: '#sample' } }
  const pictures: Record<string, string> = { morning: drawing('#9ecbff'), evening: drawing('#f2a65a') }
  return {
    ok: true,
    data: { url: pictures[id] ?? URL.createObjectURL(new Blob([PDF], { type: 'application/pdf' })) },
  }
}

const PORTFOLIO: Portfolio = {
  id: 'aruzhan',
  fullName: 'Серикова Аружан Маратовна',
  avatar: 'compass',
  grade: '10 класс',
  school: 'BINOM School, Астана',
  bio: 'Изучаю, как меняется вода в городских реках. Веду кружок юных исследователей и собираю пробы вместе с младшими классами.',
  skills: ['Анализ данных', 'Python', 'Презентации', 'Командалық жұмысты ұйымдастыру'],
  interests: ['Экология', 'Наука', 'Животные'],
  research: [
    {
      id: 'water',
      title: 'Качество воды в реке Есиль: пробы в пяти точках города',
      summary:
        'Мы взяли пробы в пяти точках и сравнили их с нормами. Больше всего нитратов ниже промышленной зоны, меньше всего у водохранилища.',
      subject: 'Биология',
      reviewer: 'Гульнара С.',
      reviewedOn: '14 декабря 2026 г.',
      defendedOn: '18 декабря 2026 г.',
      team: false,
      files: FILES,
      links: [{ url: 'https://example.com/map', label: 'Карта точек', kind: 'other' }],
    },
  ],
  projects: [
    {
      id: 'bins',
      title: 'Мектеп ауласындағы қалдықтарды бөлек жинау жүйесі',
      summary: 'Үш айда аулада қағаз, пластик және батарейка жинайтын алты орын пайда болды.',
      subject: 'Социальный проект',
      reviewer: null,
      reviewedOn: '2 ноября 2026 г.',
      defendedOn: null,
      team: true,
      files: null,
      links: [],
    },
    {
      id: 'bot',
      title: 'Бот с расписанием',
      summary: null,
      subject: null,
      reviewer: 'Ерлан Т.',
      reviewedOn: null,
      defendedOn: null,
      team: true,
      files: [],
      links: 'school',
    },
  ],
  certificates: CERTIFICATES.filter(({ revoked }) => !revoked),
  hours: {
    total: 46.5,
    actions: 12,
    since: 'сентября 2026 г.',
    rows: [
      { title: 'Субботник в Ботаническом саду', date: '12 декабря 2026 г.', hours: 3 },
      { title: 'Қарттар үйіндегі мерекелік концертті ұйымдастыру және өткізу', date: '30 ноября 2026 г.', hours: 4.5 },
      { title: null, date: null, hours: 39 },
    ],
  },
}
const NEW_HERE: Portfolio = {
  ...PORTFOLIO,
  fullName: 'Ли Дана',
  avatar: null,
  bio: null,
  skills: [],
  interests: [],
  research: [],
  projects: [],
  certificates: [],
  hours: { total: 0, actions: 0, since: null, rows: [] },
}
const WITHOUT_WORKS: Portfolio = { ...PORTFOLIO, research: [], projects: [] }

const verify: VerifyAction = async ({ code }) => {
  await soon()
  return {
    ok: true,
    data: {
      status: 'valid',
      code,
      kind: 'project_defense',
      title: 'Качество воды в реке Есиль',
      holder: 'Аружан С.',
      hoursLabel: null,
      issuedOn: '14 декабря 2026 г.',
      school: 'BINOM School, Астана',
      signatory: 'Нурланова Айгуль Сериковна, завуч',
      partners: [{ name: 'Astana Hub', sealUrl: null }],
      checkedAt: { date: { ru: '27 дек. 2026 г.', kk: '2026 ж. 27 жел.', en: '27 Dec 2026' }, time: '14:05' },
    },
  }
}

function Portfolios() {
  const [sample, setSample] = useState<'full' | 'works' | 'new'>('full')
  const preview = useSheet<Portfolio>()
  const portfolio = { full: PORTFOLIO, works: WITHOUT_WORKS, new: NEW_HERE }[sample]
  const file = ({ fileId, download }: { fileId: string; download: boolean }) => getUrl(fileId, download)
  return (
    <>
      <SegmentedControl
        size="sm"
        semantics="radio"
        aria-label="Пример"
        value={sample}
        onChange={(value) => setSample(value as typeof sample)}
        options={[
          { value: 'full', label: 'Всё' },
          { value: 'works', label: 'Без работ' },
          { value: 'new', label: 'Пусто' },
        ]}
      />
      <Button variant="soft" size="md" className="self-start" onClick={() => preview.show(portfolio)}>
        Как меня видит комиссия
      </Button>
      <div className="-mx-page border-y border-line max-md:pb-(--tabbar-h) lg:-mx-page-lg">
        <PortfolioView
          key={sample}
          mode="committee"
          portfolio={portfolio}
          getFileUrl={file}
          saved={false}
          star={star}
          check={({ code, title }) => <VerifySheet code={code} title={title} verify={verify} />}
          download={<Button block>Скачать PDF</Button>}
        />
      </div>
      {preview.value && (
        <Sheet {...preview.sheet} size="tall" width={640} title="Как меня видит комиссия">
          <PortfolioView mode="preview" portfolio={preview.value} getFileUrl={file} />
        </Sheet>
      )}
    </>
  )
}

// A review -----------------------------------------------------------------------------------------------------------

/** 2 is refused at the date, 3 because the student has sent a new version */
async function review({ decision, grade }: ReviewValues): Promise<ActionResult<ReviewSaved>> {
  await soon()
  if (grade === 2) return { ok: false, error: { key: 'teacher.review.dateBeforeSubmit', field: 'defendedOn' } }
  if (grade === 3) return { ok: false, error: { key: 'errors.work_changed' } }
  return { ok: true, data: { status: decision, certificates: 0, nextWorkId: null } }
}

function Review() {
  const draft = useReviewDraft()
  const panel = useSheet<ReviewMode>()
  return (
    <>
      <div className="flex flex-wrap gap-3">
        <Button
          size="md"
          onClick={() => {
            draft.change('decision', 'reviewed')
            panel.show('decide')
          }}
          data-testid="gallery-review-accept"
        >
          Принять работу
        </Button>
        <Button
          size="md"
          variant="soft"
          onClick={() => {
            draft.change('decision', 'needs_revision')
            panel.show('decide')
          }}
          data-testid="gallery-review-return"
        >
          На доработку
        </Button>
        <Button size="md" variant="soft" onClick={() => panel.show('reopen')} data-testid="gallery-review-reopen">
          Вернуть на доработку
        </Button>
        <Button size="md" variant="soft" onClick={() => panel.show('defence')} data-testid="gallery-review-defence">
          Отметить защиту
        </Button>
      </div>
      <p className="text-small text-muted" data-testid="gallery-review-draft">
        Черновик: {draft.dirty ? 'есть' : 'нет'}. Оценка 2: ошибка у даты; 3: у работы новая версия.
      </p>
      {panel.value && <ReviewPanel mode={panel.value} draft={draft} action={review} sheet={panel.sheet} />}
      <div className="hidden gap-6 lg:grid lg:grid-cols-[minmax(0,1fr)_25rem]">
        <FilePreview
          variant="inline"
          files={FILES}
          getUrl={getUrl}
          imageAlt={(n, m) => `Изображение к работе «Качество воды», ${n} из ${m}`}
          testId="gallery-review-file"
          className="h-180"
        />
        <div className="rounded-card border border-line p-5">
          <ReviewPanel mode="decide" draft={draft} action={review} />
        </div>
      </div>
    </>
  )
}

export function CabinetsSection() {
  const [opened, setOpened] = useState<string | null>(null)
  return (
    <ToastProvider>
      <GallerySection id="stat-tile-links" title="StatTile · картинка, ссылка, на фиолетовом">
        <div className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,7rem),1fr))] gap-3 lg:grid-cols-4">
          <StatTile value="1 204" label="участия за месяц" art="sneaker" />
          <StatTile value="312" label="работ проверено" delta="+18 за неделю" href="/dev/ui#stat" />
          <StatTile value="7,5" label="волонтёрлік сағат расталды" art="stopwatch" href="/dev/ui#stat" />
          <StatTile value={0} label="на проверке" />
        </div>
        <OnViolet>
          <div className="relative grid grid-cols-[repeat(auto-fit,minmax(min(100%,7rem),1fr))] gap-3 lg:grid-cols-4">
            <StatTile onViolet value="46" label="часов" art="stopwatch" />
            <StatTile onViolet value="5" label="грамот" href="/dev/ui#stat" />
          </div>
        </OnViolet>
      </GallerySection>

      <GallerySection id="students-table" title="DataTable · выбор строки, страницы, загрузка, пусто">
        <Table />
      </GallerySection>

      <GallerySection id="student-card" title="StudentCard · ShortlistToggle">
        <div className={MIST}>
          <ul className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
            {STUDENTS.map((student) => (
              <StudentCard
                key={student.id}
                as="li"
                student={student}
                star={star}
                actions={
                  student.note && (
                    <Button variant="soft" size="sm">
                      Заметка
                    </Button>
                  )
                }
              />
            ))}
          </ul>
        </div>
      </GallerySection>

      <GallerySection id="certificate-card" title="CertificateCard · CertificatePicture">
        <div className={MIST}>
          <ul className={CERTIFICATE_GRID}>
            {CERTIFICATES.map((one, i) => (
              <CertificateCard
                key={one.id}
                as="li"
                certificate={one}
                onOpen={i === 4 ? undefined : () => setOpened(one.id)}
              />
            ))}
          </ul>
        </div>
        <p className="text-small text-muted">Последняя карточка: {opened ?? 'ещё не нажимали'}</p>
        <div className="grid items-start gap-6 md:grid-cols-2">
          <Sampler name="CertificatePicture в листе">
            <CertificatePicture certificate={CERTIFICATES[2]!} />
          </Sampler>
          <Sampler name="CodeField · маска QDM">
            <CertificateCode />
          </Sampler>
        </div>
      </GallerySection>

      <GallerySection id="portfolio-view" title="PortfolioView · для комиссии и для ученика">
        <Portfolios />
      </GallerySection>

      <GallerySection id="review-panel" title="ReviewPanel · FilePreview inline (от 1200 px)">
        <Review />
      </GallerySection>
      <Toaster placement="bottom" />
    </ToastProvider>
  )
}
