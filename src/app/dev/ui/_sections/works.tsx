'use client'

import { useState, type ReactNode } from 'react'
import { HackathonCard } from '@/components/hackathons/hackathon-card'
import { TeamCallCard } from '@/components/teams/team-call-card'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import { PartnerSeals } from '@/components/ui/partner-seals'
import { StatusTimeline } from '@/components/ui/status-timeline'
import { VerifiedBadge } from '@/components/ui/verified-badge'
import { WorkCard } from '@/components/works/work-card'
import type { HackathonCardItem } from '@/features/hackathons/types'
import { ReportSheet } from '@/features/reports/components/report-sheet'
import { roleErrorsAfter, RoleRows } from '@/features/teams/components/role-rows'
import { TeamCallSheet } from '@/features/teams/components/team-call-sheet'
import { checkTeamCall, type RoleInput } from '@/features/teams/schemas'
import type { TeamCallItem } from '@/features/teams/types'
import { SignatureField, VisibilityField } from '@/features/works/components/privacy-fields'
import { PrivacySheet } from '@/features/works/components/privacy-sheet'
import { SubmitSheet } from '@/features/works/components/submit-sheet'
import type { FieldErrors } from '@/features/works/field-errors'
import type { AuthorDisplay, WorkCardItem, WorkVisibility } from '@/features/works/types'
import { useSheet } from '@/lib/use-sheet'
import { GallerySection, OnViolet, Row } from './gallery-section'

// /dev/ui · works, teams, hackathons and reports (docs/02 §5.6.12–§5.6.17, §5.7.2–§5.7.4, P4 §6). Sample copy is
// hard-coded here only (dev, 404 in production). The sheets call the real actions: without a sign-in they are refused.

const LONG_RU = 'Исследование качества питьевой воды в школах Сарыаркинского района и предложения по её улучшению'
const LONG_KK = 'Мектепішілік әлеуметтендірілмегендіктерімізді анықтау және оларды шешудің инновациялық жолдары'
const ID = '7a0f6f0e-3c1b-4c53-9a6e-0a5c1f1d2e3f'

/** A «photo» without a file: signed links of real covers live for an hour */
const COVER = `data:image/svg+xml,${encodeURIComponent(
  '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 300"><defs><linearGradient id="g" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#9ecbff"/><stop offset=".6" stop-color="#e8f4ff"/><stop offset=".6" stop-color="#6aa86a"/><stop offset="1" stop-color="#2f6b3a"/></linearGradient></defs><rect width="400" height="300" fill="url(#g)"/><circle cx="310" cy="70" r="34" fill="#ffd76a"/></svg>',
)}`
const SEAL = '/brand/qadam-logo@4x.png'

function Sampler({ name, children }: { name: string; children: ReactNode }) {
  return (
    <div className="flex min-w-0 flex-col gap-2">
      <p className="text-small-strong text-muted">{name}</p>
      {children}
    </div>
  )
}

/** The desktop pages are mist: cards turn white there. */
const PANEL = 'lg:-mx-6 lg:rounded-sheet lg:bg-mist lg:p-6'
const GRID = 'grid gap-x-3.5 gap-y-6 md:grid-cols-2 lg:grid-cols-3'

const work = (id: string, over: Partial<WorkCardItem> = {}): WorkCardItem => ({
  id,
  href: '#work-card',
  type: 'project',
  title: 'Бот расписания для школы',
  subject: 'Информатика',
  coverUrl: null,
  author: 'Star-9',
  status: null,
  meta: null,
  wanted: null,
  ...over,
})
type WorkSample = { name: string; context: 'mine' | 'school' | 'public'; work: WorkCardItem }
const WORKS: WorkSample[] = [
  { name: 'school · проект', context: 'school', work: work('w1') },
  {
    name: 'school · ресерч с обложкой',
    context: 'school',
    work: work('w2', { type: 'research', title: 'Качество воды в реке Есиль', subject: 'Химия', coverUrl: COVER }),
  },
  { name: 'school · ищут людей', context: 'school', work: work('w3', { wanted: 'designer', author: 'Аружан С.' }) },
  { name: 'public · автор скрыт', context: 'public', work: work('w4', { author: null, subject: null }) },
  {
    name: 'school · длинное название, своя роль',
    context: 'school',
    work: work('w5', {
      title: LONG_RU,
      type: 'research',
      subject: 'Основы права и обществознание',
      author: 'Мирас Жанболатұлы Әбдірахманов',
      wanted: 'Инженер по 3D-моделированию',
    }),
  },
  {
    name: 'school · длинное название KK, обложка',
    context: 'school',
    work: work('w6', { title: LONG_KK, subject: 'Жаратылыстану', coverUrl: COVER, wanted: 'researcher' }),
  },
  { name: 'mine · draft', context: 'mine', work: work('w7', { status: 'draft', meta: '0 файлов · 12 дек.' }) },
  {
    name: 'mine · submitted',
    context: 'mine',
    work: work('w8', { status: 'submitted', meta: '1 файл · 12 дек.', coverUrl: COVER }),
  },
  {
    name: 'mine · needs_revision',
    context: 'mine',
    work: work('w9', { status: 'needs_revision', meta: '3 файла · 12 дек.', title: LONG_KK, wanted: 'developer' }),
  },
  {
    name: 'mine · reviewed',
    context: 'mine',
    work: work('w10', { status: 'reviewed', meta: '10 файлов · 12 дек.', type: 'research' }),
  },
  { name: 'ссылка обложки истекла', context: 'public', work: work('w11', { coverUrl: '/art/no-such-cover.jpg' }) },
]

const team = (id: string, over: Partial<TeamCallItem> = {}): TeamCallItem => ({
  id,
  href: '#team-call-card',
  name: 'Eco Coders',
  roles: [
    { title: 'designer', places: 1 },
    { title: 'analyst', places: 2 },
  ],
  members: 3,
  max: 6,
  state: 'open',
  ...over,
})
const TEAMS: { name: string; team: TeamCallItem }[] = [
  { name: 'open', team: team('t1') },
  { name: 'applied', team: team('t2', { state: 'applied', roles: [{ title: 'speaker', places: 1 }] }) },
  { name: 'member', team: team('t3', { state: 'member' }) },
  { name: 'closed', team: team('t4', { state: 'closed', roles: [], members: 6 }) },
  {
    name: 'длинные слова RU',
    team: team('t5', {
      name: 'Команда · Республиканский хакатон «Технологии для людей с особыми потребностями»',
      state: 'applied',
      roles: [
        { title: 'Инженер по 3D-моделированию', places: 3 },
        { title: 'researcher', places: 1 },
        { title: 'developer', places: 2 },
        { title: 'editor', places: 1 },
      ],
    }),
  },
  { name: 'длинные слова KK', team: team('t6', { name: LONG_KK, state: 'member', members: 1, max: 1 }) },
]

const hackathon = (id: string, over: Partial<HackathonCardItem> = {}): HackathonCardItem => ({
  id,
  href: '#hackathon-card',
  title: 'Smart City Hack',
  summary: null,
  status: 'registration_open',
  dates: '20–21 дек.',
  teamSize: { min: 2, max: 4 },
  registrationUntil: '18 дек., 18:00',
  partners: [
    { name: 'BINOM School', sealUrl: null },
    { name: 'BI Group', sealUrl: null },
  ],
  teams: null,
  ...over,
})
const HACKATHONS: { name: string; hackathon: HackathonCardItem }[] = [
  { name: 'registration_open', hackathon: hackathon('h1') },
  {
    name: 'announced · с печатью',
    hackathon: hackathon('h2', {
      status: 'announced',
      teamSize: { min: 3, max: 3 },
      partners: [
        { name: 'Партнёр с печатью', sealUrl: SEAL },
        { name: 'BI Group', sealUrl: null },
      ],
    }),
  },
  { name: 'in_progress', hackathon: hackathon('h3', { status: 'in_progress', registrationUntil: null }) },
  { name: 'judging', hackathon: hackathon('h4', { status: 'judging', registrationUntil: null, partners: [] }) },
  {
    name: 'finished · витрина',
    hackathon: hackathon('h5', { status: 'finished', registrationUntil: null, teamSize: null }),
  },
  {
    name: 'длинные слова',
    hackathon: hackathon('h6', {
      title: 'Республиканский хакатон «Технологии для людей с особыми образовательными потребностями»',
      dates: '30 дек. 2026 – 2 янв. 2027',
      partners: [
        { name: 'Благотворительный фонд «Білім және ғылымды қолдау қоры»', sealUrl: null },
        { name: 'BI Group', sealUrl: null },
        { name: 'BINOM School', sealUrl: null },
      ],
    }),
  },
]

const BY = { school: 'BINOM School', reviewer: 'Гульнара С.', date: '12 дек. 2026' }

function VerifiedSamples() {
  return (
    <>
      <Row label="без источника: в карточках">
        <VerifiedBadge size={16} />
        <VerifiedBadge size={20} />
        <VerifiedBadge size={16} label />
        <VerifiedBadge size={20} label />
      </Row>
      <Row label="с источником: кнопка и окошко">
        <VerifiedBadge size={16} by={BY} />
        <VerifiedBadge size={20} by={BY} label data-testid="gallery-verified-reviewer" />
        <VerifiedBadge size={20} by={{ ...BY, reviewer: null }} label data-testid="gallery-verified-guest" />
      </Row>
      <div className="flex justify-end">
        <VerifiedBadge
          size={20}
          by={{ ...BY, school: 'Назарбаев Интеллектуальная школа физико-математического направления' }}
          data-testid="gallery-verified-edge"
        />
      </div>
    </>
  )
}

function Timelines() {
  return (
    <div className="grid gap-6 md:grid-cols-2">
      <Sampler name="работа: новое сверху">
        <StatusTimeline
          aria-label="История работы"
          items={[
            { key: 'reviewed', title: 'Проверено', date: '14 дек., 15:20', tone: 'success' },
            { key: 'sent2', title: 'Отправлено на проверку', date: '13 дек., 18:05', tone: 'info' },
            { key: 'returned', title: 'Нужна доработка', date: '12 дек., 09:30', tone: 'warning' },
            { key: 'sent', title: 'Отправлено на проверку', date: '11 дек., 20:41', tone: 'info' },
            { key: 'created', title: 'Создан черновик', date: '10 дек., 16:00', tone: 'neutral' },
          ]}
        />
      </Sampler>
      <Sampler name="хакатон: что было, что сейчас, что впереди">
        <StatusTimeline
          aria-label="Этапы"
          items={[
            { key: 'registration', title: 'Регистрация команд', date: 'до 18 дек., 18:00', state: 'done' },
            { key: 'start', title: 'Старт', date: '20 дек., 09:00', state: 'now' },
            {
              key: 'materials',
              title: 'Финальные материалы командалардың жобаларын тапсыру',
              date: 'до 21 дек., 18:00',
              state: 'next',
            },
            { key: 'results', title: 'Итоги', state: 'next' },
          ]}
        />
      </Sampler>
    </div>
  )
}

const PARTNERS = [
  { name: 'Партнёр с печатью', sealUrl: SEAL },
  { name: 'BI Group', sealUrl: null },
  { name: 'Благотворительный фонд «Білім және ғылымды қолдау қоры»', sealUrl: null },
]

function PrivacyFieldsDemo() {
  const [visibility, setVisibility] = useState<WorkVisibility>('public')
  const [signature, setSignature] = useState<AuthorDisplay>('name')
  const [hasTeam, setHasTeam] = useState(false)
  const [young, setYoung] = useState(true)
  const [reviewed, setReviewed] = useState(false)
  return (
    <div className="grid gap-6 md:grid-cols-2">
      <div className="flex min-w-0 flex-col gap-1">
        <Checkbox label="У работы есть команда" checked={hasTeam} onChange={(e) => setHasTeam(e.target.checked)} />
        <Checkbox label="Автор в 5–8 классе" checked={young} onChange={(e) => setYoung(e.target.checked)} />
        <Checkbox label="Работа проверена" checked={reviewed} onChange={(e) => setReviewed(e.target.checked)} />
      </div>
      <div className="flex min-w-0 flex-col gap-6">
        <VisibilityField value={visibility} onChange={setVisibility} reviewed={reviewed} />
        <SignatureField
          value={signature}
          onChange={setSignature}
          signature={{ pseudonym: 'Star-9', name: 'Аружан С.', young }}
          hasTeam={hasTeam}
          visibility={visibility}
        />
      </div>
    </div>
  )
}

function RoleRowsDemo() {
  const [roles, setRoles] = useState<RoleInput[]>([
    { id: 'r1', preset: 'designer', title: 'designer', slots: 2, line: 'Рисует экраны' },
    { preset: null, title: 'И', slots: 1, line: '' },
  ])
  const [errors, setErrors] = useState<FieldErrors>({})
  return (
    <div className="flex max-w-column flex-col gap-4">
      <RoleRows
        roles={roles}
        errors={errors}
        locked={{ r1: 1 }}
        onChange={(next) => {
          setErrors(roleErrorsAfter(errors, roles, next))
          setRoles(next)
        }}
      />
      <Button
        variant="soft"
        size="md"
        onClick={() => setErrors(checkTeamCall({ name: 'Eco Coders', about: '', roles }))}
        data-testid="gallery-roles-check"
      >
        Проверить
      </Button>
    </div>
  )
}

type Shown =
  'teamcall' | 'teamcall-hackathon' | 'submit' | 'submit-again' | 'submit-pending' | 'privacy' | 'privacy-teammate'
const SHEETS: { key: Shown; label: string }[] = [
  { key: 'teamcall', label: 'Набор в команду' },
  { key: 'teamcall-hackathon', label: 'Набор: с хакатона, выбор работы' },
  { key: 'submit', label: 'Отправить на проверку' },
  { key: 'submit-again', label: 'Отправить повторно, учитель выбран' },
  { key: 'submit-pending', label: 'Отправляется' },
  { key: 'privacy', label: 'Кто увидит работу: автор' },
  { key: 'privacy-teammate', label: 'Кто увидит работу: участник команды' },
]

function SheetsDemo() {
  const [shown, setShown] = useState<Shown | null>(null)
  const report = useSheet<true>()
  const close = () => setShown(null)
  const privacy = { workId: ID, onClose: close, visibility: 'school', authorDisplay: 'name', hasFiles: true } as const
  return (
    <div className="flex flex-wrap gap-3">
      {SHEETS.map(({ key, label }) => (
        <Button key={key} variant="soft" size="md" onClick={() => setShown(key)} data-testid={`gallery-sheet-${key}`}>
          {label}
        </Button>
      ))}
      <Button variant="soft" size="md" onClick={() => report.show(true)} data-testid="gallery-sheet-report">
        Пожаловаться
      </Button>
      <TeamCallSheet open={shown === 'teamcall'} onClose={close} context="work" workId={ID} />
      <TeamCallSheet
        open={shown === 'teamcall-hackathon'}
        onClose={close}
        context="hackathon"
        name="Команда · Smart City Hack"
        about="Собираем команду на хакатон «Smart City Hack»."
        works={[
          { id: ID, title: 'Бот расписания для школы' },
          { id: '2', title: LONG_RU },
        ]}
      />
      <SubmitSheet
        open={shown === 'submit'}
        onClose={close}
        reviewer={null}
        again={false}
        pending={false}
        onConfirm={close}
      />
      <SubmitSheet
        open={shown === 'submit-again'}
        onClose={close}
        reviewer="Гульнара Сериковна Әбдірахманова"
        again
        pending={false}
        onConfirm={close}
      />
      {/* A tap on the scrim must not close it: reload the page to go on */}
      <SubmitSheet
        open={shown === 'submit-pending'}
        onClose={close}
        reviewer={null}
        again={false}
        pending
        onConfirm={close}
      />
      <PrivacySheet
        {...privacy}
        open={shown === 'privacy'}
        signature={{ pseudonym: 'Star-9', name: 'Аружан С.', young: true }}
        hasTeam={false}
        reviewed={false}
      />
      <PrivacySheet {...privacy} open={shown === 'privacy-teammate'} signature={null} hasTeam reviewed />
      {/* Not before it is asked for, as on the pages: it stands in <body>, and the server has none */}
      {report.value && <ReportSheet {...report.sheet} target={{ type: 'work', id: ID }} />}
    </div>
  )
}

export function WorksSection() {
  return (
    <>
      <GallerySection id="work-card" title="WorkCard">
        <div className={`${GRID} ${PANEL}`}>
          {WORKS.map(({ name, context, work }) => (
            <Sampler key={work.id} name={name}>
              <WorkCard work={work} context={context} />
            </Sampler>
          ))}
        </div>
        <p className="text-small-strong text-muted">На белой странице (витрина): data-surface=&quot;white&quot;</p>
        <ul data-surface="white" className={GRID}>
          {WORKS.slice(1, 4).map(({ work }) => (
            <WorkCard key={work.id} as="li" work={work} context="public" />
          ))}
        </ul>
      </GallerySection>

      <GallerySection id="team-call-card" title="TeamCallCard">
        <div className={`${GRID} ${PANEL}`}>
          {TEAMS.map(({ name, team }) => (
            <Sampler key={team.id} name={name}>
              <TeamCallCard team={team} />
            </Sampler>
          ))}
        </div>
      </GallerySection>

      <GallerySection id="hackathon-card" title="HackathonCard">
        <div className={`${GRID} ${PANEL}`}>
          {HACKATHONS.map(({ name, hackathon }) => (
            <Sampler key={hackathon.id} name={name}>
              <HackathonCard hackathon={hackathon} />
            </Sampler>
          ))}
          <Sampler name="кнопка (onOpen)">
            <HackathonCard hackathon={hackathon('h7')} onOpen={() => {}} />
          </Sampler>
        </div>
      </GallerySection>

      <GallerySection id="verified-badge" title="VerifiedBadge">
        <VerifiedSamples />
      </GallerySection>

      <GallerySection id="status-timeline" title="StatusTimeline">
        <Timelines />
      </GallerySection>

      <GallerySection id="partner-seals" title="PartnerSeals">
        <PartnerSeals partners={PARTNERS} aria-label="Партнёры" />
        <PartnerSeals partners={PARTNERS} size={48} aria-label="Партнёры" />
        <OnViolet>
          <PartnerSeals partners={PARTNERS} tone="onViolet" aria-label="Партнёры" />
        </OnViolet>
      </GallerySection>

      <GallerySection id="privacy-fields" title="VisibilityField · SignatureField">
        <PrivacyFieldsDemo />
      </GallerySection>

      <GallerySection id="role-rows" title="RoleRows">
        <RoleRowsDemo />
      </GallerySection>

      <GallerySection id="work-sheets" title="TeamCallSheet · SubmitSheet · PrivacySheet · ReportSheet">
        <SheetsDemo />
      </GallerySection>
    </>
  )
}
