'use client'

import { useState } from 'react'
import { NotificationItem } from '@/components/notifications/notification-item'
import { Button } from '@/components/ui/button'
import { CelebrationScreen } from '@/components/ui/celebration-screen'
import { Chip } from '@/components/ui/chip'
import { ChoiceTile } from '@/components/ui/choice-tile'
import { FilterBar } from '@/components/ui/filter-bar'
import { FilterGroup, FilterSheet } from '@/components/ui/filter-sheet'
import { StatusPill } from '@/components/ui/status-pill'
import { AttendanceRow } from '@/components/volunteer/attendance-row'
import { EventCard } from '@/components/volunteer/event-card'
import { JoinAction } from '@/components/volunteer/join-action'
import { categories } from '@/config/categories'
import type { AttendanceRowData } from '@/features/attendance/types'
import type { NotificationRow } from '@/features/notifications/types'
import type { EventCardInitiative, EventCardViewer } from '@/features/volunteer/types'
import { GallerySection } from './gallery-section'

// /dev/ui · volunteering and notifications (docs/02 §5.4.14, §5.7.1, §5.7.12–§5.7.14, §5.7.17). Sample copy is
// hard-coded here only (dev, 404 in production).

const LONG_RU = 'Экологический субботник и высадка елей в Ботаническом саду вместе с благотворительным фондом'
const LONG_KK = 'Қарттар үйіндегі ардагерлерге арналған мерекелік концертті ұйымдастыруға көмектесейік'

const card = (id: string, over: Partial<EventCardInitiative> = {}): EventCardInitiative => ({
  id,
  href: '#event-card',
  title: 'Субботник в Ботаническом саду',
  category: 'ecology',
  format: 'offline',
  dateLabel: 'сб, 19 дек., 10:00',
  day: '19',
  month: 'дек.',
  timeLabel: '10:00',
  isToday: false,
  hoursLabel: '3',
  capacity: 30,
  taken: 12,
  waitlistEnabled: true,
  organiser: { kind: 'person', name: 'Гульнара Сериковна' },
  gradeMin: null,
  gradeMax: null,
  ...over,
})

type Sample = { name: string; initiative: EventCardInitiative; viewer: EventCardViewer; position?: number }
const CARDS: Sample[] = [
  { name: 'none · есть места', initiative: card('open'), viewer: 'none' },
  {
    name: 'none · осталось мало',
    initiative: card('few', {
      title: LONG_RU,
      taken: 27,
      format: 'hybrid',
      organiser: { kind: 'student', curator: 'Гульнара Сериковна' },
    }),
    viewer: 'none',
  },
  {
    name: 'none · мест нет, есть очередь',
    initiative: card('queue', {
      title: LONG_KK,
      category: 'helping',
      dateLabel: 'сс, 22 жел., 15:30',
      taken: 30,
      organiser: { kind: 'school', name: 'BINOM School' },
    }),
    viewer: 'none',
  },
  {
    name: 'none · мест нет, очереди нет',
    initiative: card('full', { taken: 30, waitlistEnabled: false, organiser: { kind: 'student', curator: null } }),
    viewer: 'none',
  },
  {
    name: 'unconfirmed · без ограничения мест',
    initiative: card('school', { title: 'Онлайн-уроки для младших классов', format: 'online', capacity: null }),
    viewer: 'unconfirmed',
  },
  { name: 'registered · сегодня', initiative: card('today', { isToday: true, taken: 13 }), viewer: 'registered' },
  { name: 'registered', initiative: card('in', { organiser: { kind: 'none' } }), viewer: 'registered' },
  { name: 'waitlisted', initiative: card('line', { taken: 30 }), viewer: 'waitlisted', position: 2 },
  { name: 'pending', initiative: card('wait', { taken: 30 }), viewer: 'pending' },
  { name: 'confirmed', initiative: card('done'), viewer: 'confirmed' },
  { name: 'cancelled', initiative: card('off', { hoursLabel: null }), viewer: 'cancelled' },
  { name: 'ineligible', initiative: card('grades', { gradeMin: 9, gradeMax: 11 }), viewer: 'ineligible' },
  { name: 'closed', initiative: card('closed', { hoursLabel: '1,5' }), viewer: 'closed' },
]

const JOIN = CARDS.filter(({ initiative }) =>
  ['open', 'queue', 'full', 'school', 'today', 'line', 'wait', 'done', 'grades', 'closed'].includes(initiative.id),
)

const noop = () => {}

/** Joins without a server: the spinner, then the pill, and back. */
function LiveCard() {
  const [viewer, setViewer] = useState<EventCardViewer>('none')
  const [pending, setPending] = useState(false)
  const join = () => {
    setPending(true)
    window.setTimeout(() => {
      setPending(false)
      setViewer('registered')
    }, 300)
  }
  return (
    <Sampler name="Нажми «Записаться»">
      <EventCard initiative={card('live')} viewer={viewer} pending={pending} onJoin={join} />
      <Button variant="ghost" size="md" onClick={() => setViewer('none')}>
        Сбросить
      </Button>
    </Sampler>
  )
}

function Sampler({ name, children }: { name: string; children: React.ReactNode }) {
  return (
    <div className="flex min-w-0 flex-col gap-2">
      <p className="text-small-strong text-muted">{name}</p>
      {children}
    </div>
  )
}

/** The desktop pages are mist: cards turn white there. */
const PANEL = 'lg:-mx-6 lg:rounded-sheet lg:bg-mist lg:p-6'
const LIST = 'lg:max-w-reading lg:rounded-card lg:bg-white'

const person = (id: string, over: Partial<AttendanceRowData> = {}): AttendanceRowData => ({
  signupId: id,
  userId: id,
  name: 'Аружан Садыкова',
  gradeLabel: '9 класс',
  avatarPreset: 'rocket',
  status: 'registered',
  markedAtLabel: null,
  hours: 3,
  hoursChanged: false,
  confirmed: false,
  dispute: null,
  ...over,
})

function LiveAttendanceRow() {
  const [present, setPresent] = useState(false)
  return (
    <AttendanceRow
      row={person('live', { status: present ? 'attended' : 'registered', markedAtLabel: present ? '10:02' : null })}
      onToggle={setPresent}
      onChangeHours={noop}
      onUnmark={() => setPresent(false)}
    />
  )
}

const note = (id: string, over: Partial<NotificationRow> = {}): NotificationRow => ({
  id,
  kind: 'initiative.joined',
  art: 'nametag',
  title: 'Ты в списке: «Субботник в Ботаническом саду»',
  body: 'сб, 19 дек., 10:00. В день акции покажи свой QR организатору.',
  timeLabel: '10:02',
  unread: true,
  href: '#notification-item',
  ...over,
})

const WHEN = ['Любая', 'Сегодня', 'Эта неделя', 'Этот месяц', 'Выбрать даты']

function FilterDemo() {
  const [open, setOpen] = useState(false)
  const [counting, setCounting] = useState(false)
  const [when, setWhen] = useState('Любая')
  const [quick, setQuick] = useState<string[]>([])
  const [topics, setTopics] = useState<string[]>(['ecology'])
  const flip = (list: string[], key: string) => (list.includes(key) ? list.filter((k) => k !== key) : [...list, key])
  const recount = () => {
    setCounting(true)
    window.setTimeout(() => setCounting(false), 600)
  }
  const count = (when === 'Любая' ? 0 : 1) + quick.length + (topics.length > 0 ? 1 : 0)
  return (
    <>
      <div className="-mx-page">
        <FilterBar
          legend="Быстрые фильтры"
          under="pushed"
          activeCount={count}
          onOpenFilters={() => setOpen(true)}
          triggerTestId="gallery-filter-trigger"
          active={
            topics.length > 0
              ? [{ key: 'topics', label: `Категории: ${topics.length}`, onRemove: () => setTopics([]) }]
              : []
          }
          toggles={['Эта неделя', 'Офлайн', 'Онлайн', 'Есть места'].map((label) => ({
            key: label,
            label,
            selected: quick.includes(label),
            onToggle: () => setQuick(flip(quick, label)),
          }))}
        />
      </div>
      <FilterSheet
        open={open}
        onClose={() => setOpen(false)}
        count={counting ? null : 12}
        labels={{ reset: 'Сбросить', show: (n) => `Показать ${n}` }}
        onReset={() => {
          setWhen('Любая')
          setTopics([])
          recount()
        }}
        onShow={() => setOpen(false)}
        data-testid="gallery-filter-sheet"
      >
        <FilterGroup legend="Дата" selection="single">
          {WHEN.map((label) => (
            <Chip
              key={label}
              as="radio"
              name="gallery-when"
              value={label}
              label={label}
              checked={when === label}
              onChange={() => {
                setWhen(label)
                recount()
              }}
            />
          ))}
        </FilterGroup>
        <FilterGroup legend="Категория" selection="multi" layout="tiles">
          {categories.map((c) => (
            <ChoiceTile
              key={c.key}
              variant="row"
              multi
              art={c.art}
              label={c.key}
              checked={topics.includes(c.key)}
              onChange={() => {
                setTopics(flip(topics, c.key))
                recount()
              }}
            />
          ))}
        </FilterGroup>
      </FilterSheet>
    </>
  )
}

function CelebrationDemo() {
  const [shown, setShown] = useState<'join' | 'certificate' | null>(null)
  return (
    <div className="flex flex-wrap gap-3">
      <Button variant="soft" size="md" onClick={() => setShown('join')} data-testid="gallery-celebration-join">
        Первая запись
      </Button>
      <Button
        variant="soft"
        size="md"
        onClick={() => setShown('certificate')}
        data-testid="gallery-celebration-certificate"
      >
        Первая грамота, две кнопки
      </Button>
      {shown === 'join' && (
        <CelebrationScreen
          art="sneaker"
          title="Первая акция — ты в деле!"
          body="В день акции покажи свой QR организатору."
          primary={{ children: 'Понятно' }}
          onClose={() => setShown(null)}
        />
      )}
      {shown === 'certificate' && (
        <CelebrationScreen
          art="rosette"
          title="Твоя первая грамота!"
          body="Её можно скачать и показать по ссылке."
          primary={{ children: 'Открыть' }}
          secondary={{ children: 'Позже' }}
          onClose={() => setShown(null)}
        />
      )}
    </div>
  )
}

export function VolunteerSection() {
  return (
    <>
      <GallerySection id="event-card" title="EventCard · feed">
        <div className={`grid gap-x-3.5 gap-y-6 md:grid-cols-2 lg:grid-cols-3 ${PANEL}`}>
          {CARDS.map(({ name, initiative, viewer, position }) => (
            <Sampler key={name} name={name}>
              <EventCard
                initiative={initiative}
                viewer={viewer}
                waitlistPosition={position}
                onJoin={noop}
                onConfirmSchool={noop}
              />
            </Sampler>
          ))}
          <Sampler name="none · загрузка">
            <EventCard initiative={card('busy')} viewer="none" onJoin={noop} pending />
          </Sampler>
          <Sampler name="action вместо кнопки">
            <EventCard
              initiative={card('own', { organiser: { kind: 'student', curator: null } })}
              viewer="closed"
              action={<StatusPill kind="initiative_status" status="pending_approval" label="Ждёт одобрения учителя" />}
            />
          </Sampler>
          <Sampler name="preview (inert)">
            <EventCard initiative={card('preview', { title: LONG_RU })} viewer="none" variant="preview" />
          </Sampler>
          <LiveCard />
        </div>
      </GallerySection>

      <GallerySection id="join-action" title="JoinAction · lg (страница акции)">
        <div className="grid items-start gap-x-3.5 gap-y-6 md:grid-cols-2 lg:grid-cols-3">
          {JOIN.map(({ name, initiative, viewer, position }) => (
            <Sampler key={name} name={name}>
              <div className="flex flex-wrap items-center gap-3">
                <JoinAction
                  size="lg"
                  initiative={initiative}
                  viewer={viewer}
                  waitlistPosition={position}
                  onJoin={noop}
                  onConfirmSchool={noop}
                />
              </div>
            </Sampler>
          ))}
        </div>
      </GallerySection>

      <GallerySection id="event-card-compact" title="EventCard · compact">
        <div className={PANEL}>
          <ul className={`${LIST} lg:px-6 lg:py-2`}>
            <EventCard as="li" variant="compact" initiative={card('c1')} viewer="none" />
            <EventCard as="li" variant="compact" initiative={card('c2')} viewer="registered" />
            <EventCard
              as="li"
              variant="compact"
              initiative={card('c3', { title: LONG_KK, day: '22', month: 'жел.', timeLabel: '15:30' })}
              viewer="waitlisted"
              waitlistPosition={2}
            />
            <EventCard as="li" variant="compact" initiative={card('c4', { title: LONG_RU })} viewer="cancelled" />
          </ul>
        </div>
      </GallerySection>

      <GallerySection id="attendance-row" title="AttendanceRow">
        <div className={PANEL}>
          <ul className={`${LIST} lg:px-6 lg:py-2`}>
            <LiveAttendanceRow />
            <AttendanceRow
              row={person('marked', { name: 'Диас Ахметов', status: 'attended', markedAtLabel: '10:02' })}
              onToggle={noop}
              onChangeHours={noop}
              onUnmark={noop}
            />
            <AttendanceRow
              row={person('hours', {
                name: 'Мирас Жанболатұлы Әбдірахманов',
                avatarPreset: null,
                status: 'attended',
                hours: 2.5,
                hoursChanged: true,
                markedAtLabel: '10:04',
              })}
              onToggle={noop}
              onChangeHours={noop}
              onUnmark={noop}
            />
            <AttendanceRow
              row={person('pending', { name: 'Отметка в пути', status: 'attended' })}
              onToggle={noop}
              pending
            />
            <AttendanceRow row={person('coordinator', { name: 'Без меню · координатор' })} onToggle={noop} />
            <AttendanceRow
              row={person('disabled', { name: 'Отметка закрыта' })}
              onToggle={noop}
              disabled
              helper="Отмечать можно за час до начала."
            />
            <AttendanceRow
              row={person('confirmed', { name: 'Подтверждено', status: 'attended', confirmed: true })}
              onChangeHours={noop}
            />
            <AttendanceRow row={person('absent', { name: 'Не пришёл', status: 'no_show', confirmed: true })} />
            <AttendanceRow
              row={person('dispute', { name: 'Есть сообщение', dispute: 'Меня отметили, но часы не те: было 3.' })}
              onToggle={noop}
              onChangeHours={noop}
            />
          </ul>
        </div>
      </GallerySection>

      <GallerySection id="filter-bar" title="FilterBar · FilterSheet">
        <FilterDemo />
      </GallerySection>

      <GallerySection id="notification-item" title="NotificationItem">
        <div className={PANEL}>
          <ul className={`-mx-page overflow-hidden lg:mx-0 ${LIST}`}>
            <NotificationItem item={note('n1')} />
            <NotificationItem
              item={note('n2', { art: 'medal-check', title: 'Грамота выдана', body: null, unread: false })}
            />
            <NotificationItem
              item={note('n3', {
                art: 'megaphone',
                title: 'Сен тізімдесің: «Қарттар үйіндегі мерекелік концерт»',
                body: 'Бұл жерде бір жолға сыймайтын ұзын түсіндірме мәтін тұр, сондықтан ол екі жолдан кейін үзіледі де, қалғаны хабарламаның өз бетінде ашылады.',
                timeLabel: '19 жел.',
              })}
            />
            <NotificationItem
              item={note('n4', {
                art: 'hourglass',
                title: 'Без ссылки: просто текст',
                unread: false,
                href: null,
              })}
            />
          </ul>
        </div>
      </GallerySection>

      <GallerySection id="celebration-screen" title="CelebrationScreen">
        <CelebrationDemo />
      </GallerySection>
    </>
  )
}
