import Link from 'next/link'
import type { ReactNode } from 'react'
import { ActivityStrip, type ActivityDay } from '@/components/ui/activity-strip'
import { Art } from '@/components/ui/art'
import { Avatar, AvatarStack } from '@/components/ui/avatar'
import { Button } from '@/components/ui/button'
import { CARD_LINK, Card } from '@/components/ui/card'
import { DataTable } from '@/components/ui/data-table'
import { EmptyState } from '@/components/ui/empty-state'
import { Glyph } from '@/components/ui/glyph'
import { ListRow } from '@/components/ui/list-row'
import { ProgressBar } from '@/components/ui/progress-bar'
import { Ring } from '@/components/ui/ring'
import { SectionHeader } from '@/components/ui/section-header'
import { SettingsSection } from '@/components/ui/settings-section'
import { StatTile } from '@/components/ui/stat-tile'
import { StatusPill, type StatusPillProps } from '@/components/ui/status-pill'
import { SummaryCard } from '@/components/ui/summary-card'
import { Tag } from '@/components/ui/tag'
import { TextLink } from '@/components/ui/text-link'
import { Toggle } from '@/components/ui/toggle'
import type { ArtName } from '@/config/art'
import { cn } from '@/lib/cn'

// /dev/ui · display components (docs/02 §5.6.1–§5.6.13). Sample copy is hard-coded here only (dev, 404 in production).

const SCHOOLS = [
  { id: 'binom', name: 'Школа BINOM', city: 'Астана', students: 640 },
  { id: 'lyceum', name: 'Лицей № 5', city: 'Алматы', students: 1240 },
]

function Gallery({ id, name, children }: { id: string; name: string; children: ReactNode }) {
  return (
    <section data-testid={`gallery-${id}`} aria-labelledby={`gallery-${id}-title`} className="flex flex-col gap-4">
      <h2 id={`gallery-${id}-title`} className="text-heading">
        {name}
      </h2>
      {children}
    </section>
  )
}

function Demo({ caption, children, className }: { caption: string; children: ReactNode; className?: string }) {
  return (
    <div className={cn('flex min-w-0 flex-col gap-2', className)}>
      <p className="text-small-strong text-muted">{caption}</p>
      {children}
    </div>
  )
}

function MistPanel({ children, className }: { children: ReactNode; className?: string }) {
  return <div className={cn('rounded-card bg-mist p-4', className)}>{children}</div>
}

function VioletPanel({ children }: { children: ReactNode }) {
  return (
    <div data-surface="violet" className="flex flex-wrap items-center gap-2 rounded-card bg-violet p-4">
      {children}
    </div>
  )
}

/** Rows bleed 12 px into the padding, as they do into the page padding. */
function RowBox({ children }: { children: ReactNode }) {
  return <div className="max-w-reading rounded-card border border-line px-4 py-1">{children}</div>
}

const PILL_GROUPS: { kind: string; pills: StatusPillProps[] }[] = [
  {
    kind: 'work_status',
    pills: [
      { kind: 'work_status', status: 'draft', label: 'Черновик' },
      { kind: 'work_status', status: 'submitted', label: 'На проверке' },
      { kind: 'work_status', status: 'needs_revision', label: 'Нужна доработка' },
      { kind: 'work_status', status: 'reviewed', label: 'Проверено' },
    ],
  },
  {
    kind: 'signup_status',
    pills: [
      { kind: 'signup_status', status: 'registered', label: 'В списке' },
      { kind: 'signup_status', status: 'waitlisted', label: 'Лист ожидания' },
      { kind: 'signup_status', status: 'cancelled', label: 'Запись отменена' },
      { kind: 'signup_status', status: 'attended', label: 'Ждёт подтверждения' },
      { kind: 'signup_status', status: 'attended', confirmed: true, label: 'Участие подтверждено' },
      { kind: 'signup_status', status: 'no_show', label: 'Не отмечено' },
    ],
  },
  {
    kind: 'application_status',
    pills: [
      { kind: 'application_status', status: 'pending', label: 'Заявка отправлена' },
      { kind: 'application_status', status: 'accepted', label: 'Ты в команде' },
      { kind: 'application_status', status: 'declined', label: 'Не в этот раз' },
      { kind: 'application_status', status: 'withdrawn', label: 'Заявка отозвана' },
    ],
  },
  {
    kind: 'initiative_status',
    pills: [
      { kind: 'initiative_status', status: 'draft', label: 'Черновик' },
      { kind: 'initiative_status', status: 'pending_approval', label: 'Ждёт одобрения учителя' },
      { kind: 'initiative_status', status: 'published', label: 'Открыта запись' },
      { kind: 'initiative_status', status: 'cancelled', label: 'Отменена' },
      { kind: 'initiative_status', status: 'completed', label: 'Акция прошла' },
    ],
  },
  {
    kind: 'hackathon_status',
    pills: [
      { kind: 'hackathon_status', status: 'announced', label: 'Скоро' },
      { kind: 'hackathon_status', status: 'registration_open', label: 'Регистрация открыта' },
      { kind: 'hackathon_status', status: 'in_progress', label: 'Идёт' },
      { kind: 'hackathon_status', status: 'judging', label: 'Итоги готовятся' },
      { kind: 'hackathon_status', status: 'finished', label: 'Завершён' },
    ],
  },
  {
    kind: 'coupon_status',
    pills: [
      { kind: 'coupon_status', status: 'active', label: 'Активен' },
      { kind: 'coupon_status', status: 'redeemed', label: 'Погашен' },
      { kind: 'coupon_status', status: 'void', label: 'Аннулирован' },
    ],
  },
  {
    kind: 'certificate_status',
    pills: [
      { kind: 'certificate_status', status: 'issued', label: 'Действителен' },
      { kind: 'certificate_status', status: 'revoked', label: 'Отозван' },
    ],
  },
  {
    kind: 'teacher_status',
    pills: [
      { kind: 'teacher_status', status: 'pending', label: 'Ждёт подтверждения' },
      { kind: 'teacher_status', status: 'verified', label: 'Подтверждён' },
      { kind: 'teacher_status', status: 'rejected', label: 'Отклонён' },
      { kind: 'teacher_status', status: 'revoked', label: 'Доступ отозван' },
    ],
  },
  {
    kind: 'campaign_status',
    pills: [
      { kind: 'campaign_status', status: 'draft', label: 'Черновик' },
      { kind: 'campaign_status', status: 'live', label: 'Запущена' },
      { kind: 'campaign_status', status: 'closed', label: 'Остановлена' },
    ],
  },
  {
    kind: 'campaign_mode',
    pills: [
      { kind: 'campaign_mode', status: 'test', label: 'Тестовый режим' },
      { kind: 'campaign_mode', status: 'live', label: 'Боевой режим' },
    ],
  },
]

// Sample week (Mon 14 – Sun 20 Dec 2026); the server formats these strings in the real app (docs/02 §8.4).
const WEEK: ActivityDay[] = [
  { date: '2026-12-14', label: 'Пн, 14 декабря', weekday: 'пн', state: 'confirmed' },
  { date: '2026-12-15', label: 'Вт, 15 декабря', weekday: 'вт', state: 'confirmed' },
  { date: '2026-12-16', label: 'Ср, 16 декабря', weekday: 'ср', state: 'none' },
  { date: '2026-12-17', label: 'Чт, 17 декабря', weekday: 'чт', state: 'planned' },
  { date: '2026-12-18', label: 'Пт, 18 декабря', weekday: 'пт', state: 'none' },
  { date: '2026-12-19', label: 'Сб, 19 декабря', weekday: 'сб', state: 'none' },
  { date: '2026-12-20', label: 'Вс, 20 декабря', weekday: 'вс', state: 'none' },
]

const PRESETS: { size: 24 | 32 | 40 | 56 | 96 | 160; preset: ArtName }[] = [
  { size: 24, preset: 'rocket' },
  { size: 32, preset: 'lightbulb' },
  { size: 40, preset: 'compass' },
  { size: 56, preset: 'sneaker' },
  { size: 96, preset: 'sun' },
  { size: 160, preset: 'summit' },
]
const NAMES: { size: 24 | 32 | 40 | 56 | 96 | 160; name: string }[] = [
  { size: 24, name: 'Аружан С.' },
  { size: 32, name: 'Г. Сериковна' },
  { size: 40, name: 'Әлия Қасымова' },
  { size: 56, name: 'Ержан' },
  { size: 96, name: 'Dana K.' },
  { size: 160, name: 'Нурлан Б.' },
]
const TEAM = [
  { name: 'Аружан С.', preset: 'rocket' as const },
  { name: 'Ержан Т.' },
  { name: 'Әлия Қ.', preset: 'sun' as const },
  { name: 'Нурлан Б.' },
  { name: 'Дана К.' },
  { name: 'Тимур А.' },
]

export function DisplaySection() {
  return (
    <div className="flex flex-col gap-12">
      <Gallery id="card" name="Card">
        <div className="grid gap-4 md:grid-cols-2">
          <Demo caption='tone="mist" (по умолчанию на белом)'>
            <Card title="Субботник в Ботаническом саду">
              <p className="text-small text-muted">сб, 19 дек., 10:00 · 12 из 30 мест</p>
            </Card>
          </Demo>
          <Demo caption='tone="white" на mist-странице'>
            <MistPanel>
              <Card tone="white" title="Сбор книг для библиотеки">
                <p className="text-small text-muted">пт, 18 дек., 15:00</p>
              </Card>
            </MistPanel>
          </Demo>
          <Demo caption='tone="lilac"'>
            <Card tone="lilac">
              <div className="flex items-start gap-3.5">
                <Art name="gradcap" size={40} />
                <div className="flex flex-col gap-1">
                  <h3 className="text-heading">Подтверди школу</h3>
                  <p className="text-small text-muted">Введи код школы — и можно записываться на акции.</p>
                  <TextLink href="/home" tone="violet-press">
                    Ввести код
                  </TextLink>
                </div>
              </div>
            </Card>
          </Demo>
          <Demo caption='tone="violet" pattern="sm" quiet (текст в тихой зоне)'>
            <Card tone="violet" quiet className="min-h-40 justify-end">
              <p className="text-title tabular-nums">24</p>
              <p className="text-label">часа волонтёрства</p>
            </Card>
          </Demo>
        </div>
        <div className="grid gap-4 md:grid-cols-2">
          <Demo caption="interactive · title + href, кнопка внутри (relative z-10)">
            <Card interactive title="Субботник в Ботаническом саду" href="/volunteer">
              <div className="flex flex-wrap gap-2">
                <Tag tone="quiet" label="Офлайн" />
                <Tag label="+3 ч" />
              </div>
              <Button variant="white" size="sm" className="relative z-10 self-start">
                В лист ожидания
              </Button>
            </Card>
          </Demo>
          <Demo caption='interactive · tone="white" на mist'>
            <MistPanel>
              <Card tone="white" interactive title="Хакатон «Умный город»" href="/hackathons">
                <p className="text-small text-muted">20–21 дек. · Команды 3–5 человек</p>
              </Card>
            </MistPanel>
          </Demo>
          <Demo caption='interactive · tone="lilac"'>
            <Card tone="lilac" interactive>
              <p className="text-small-strong text-violet-press">Команда ищет</p>
              <h3 className="text-heading">
                <Link href="/teams" className={CARD_LINK}>
                  Сортировка мусора в школе
                </Link>
              </h3>
              <div className="flex flex-wrap gap-2">
                <Tag tone="swap" label="Дизайнер · 1" />
                <Tag tone="swap" label="Фронтенд · 2" />
              </div>
              <p className="text-small text-muted">4 из 6 участников</p>
            </Card>
          </Demo>
          <Demo caption='interactive · tone="violet" pattern="md" quiet'>
            <Card tone="violet" pattern="md" quiet interactive className="min-h-40 justify-end">
              <p className="text-small-strong">Хакатон · 20–21 дек</p>
              <h3 className="text-heading">
                <Link href="/hackathons" className={CARD_LINK}>
                  Умный город
                </Link>
              </h3>
            </Card>
          </Demo>
          <Demo caption="interactive · CARD_LINK в своей разметке (как EventCard)">
            <Card as="article" interactive>
              <div className="flex items-start gap-3.5">
                <span className="flex size-14 shrink-0 items-center justify-center rounded-field bg-lilac">
                  <Art name="seedling" size={40} />
                </span>
                <div className="flex min-w-0 flex-col gap-0.5">
                  <p className="text-small text-muted">сб, 19 дек., 10:00</p>
                  <h3 className="text-heading">
                    <Link href="/volunteer" className={CARD_LINK}>
                      Посадка деревьев у школы
                    </Link>
                  </h3>
                </div>
              </div>
              <div className="flex items-center justify-between gap-3">
                <span className="flex items-center gap-2 text-small text-muted">
                  <Avatar name="Г. Сериковна" size={24} decorative />
                  Г. Сериковна
                </span>
                <StatusPill kind="signup_status" status="registered" label="В списке" />
              </div>
            </Card>
          </Demo>
          <Demo caption='padding={32} radius="sheet"'>
            <Card padding={32} radius="sheet" title="Пока нет работ.">
              <p className="text-body text-muted">Опубликуй проект или ресерч — учитель проверит.</p>
            </Card>
          </Demo>
        </div>
      </Gallery>

      <Gallery id="list-row" name="ListRow">
        <Demo caption='variant="default": chevron (href), sublabel, Avatar 40, glyph 24 + tag'>
          <RowBox>
            <ListRow leading={<Art name="nametag" size={28} />} label="Имя" value="Аружан С." href="/me/settings" />
            <ListRow
              leading={<Art name="envelope" size={28} />}
              label="Почта"
              value="a•••@gmail.com"
              href="/me/settings"
            />
            <ListRow
              leading={<Avatar name="Аружан С." size={40} decorative />}
              label="Аружан С."
              sublabel="9 класс · BINOM School"
              href="/me"
            />
            <ListRow
              leading={<Glyph name="bell" />}
              label="Новая акция рядом со школой"
              sublabel="2 часа назад"
              trailing="tag"
              trailingContent={<StatusPill kind="signup_status" status="waitlisted" label="Лист ожидания" />}
              href="/notifications"
            />
          </RowBox>
        </Demo>
        <Demo caption='trailing="toggle" (строка — label переключателя), "button", "none"'>
          <RowBox>
            <ListRow
              leading={<Art name="megaphone" size={28} />}
              label="Новые акции"
              trailing="toggle"
              trailingContent={<Toggle defaultChecked />}
            />
            <ListRow
              leading={<Art name="search-speech" size={28} />}
              label="Показывать приёмным комиссиям"
              sublabel="Комиссия видит твои проверенные работы под твоим именем."
              trailing="toggle"
              trailingContent={<Toggle />}
            />
            <ListRow
              leading={<Art name="phone" size={28} />}
              label="Telegram"
              sublabel="Не связан"
              trailing="button"
              trailingContent={
                <Button variant="soft" size="sm">
                  Связать Telegram
                </Button>
              }
            />
            <ListRow leading={<Art name="stopwatch" size={28} />} label="Субботник" sublabel="14 дек." value="3 ч" />
            <ListRow leading={<Art name="trash" size={28} />} label="Удалить аккаунт" href="/me/settings" />
          </RowBox>
        </Demo>
        <Demo caption='variant="summary" (as="li" в списке)'>
          <RowBox>
            <ul>
              <ListRow
                as="li"
                variant="summary"
                label="Код"
                value={<span className="tabular-nums tracking-code whitespace-nowrap">QDM-7K2F-9QX3</span>}
              />
              <ListRow as="li" variant="summary" label="Выдан" value="14 декабря 2026 г." />
              <ListRow as="li" variant="summary" label="Тип работы" value="Проект" href="/projects/new" />
            </ul>
          </RowBox>
        </Demo>
      </Gallery>

      <Gallery id="settings-section" name="SettingsSection">
        <div className="max-w-reading">
          <SettingsSection title="Аккаунт" footnote="Почту и телефон не видят гости и поисковики." className="mt-0">
            <ListRow leading={<Art name="nametag" size={28} />} label="Имя" value="Аружан С." href="/me/settings" />
            <ListRow
              leading={<Art name="envelope" size={28} />}
              label="Почта"
              value="a•••@gmail.com"
              href="/me/settings"
            />
            <ListRow leading={<Art name="gradcap" size={28} />} label="Школа и класс" value="BINOM, 9 класс" />
          </SettingsSection>
          <SettingsSection title="Уведомления" footnote="Тихие часы: 22:00–08:00. Сообщения в Telegram придут утром.">
            <ListRow
              leading={<Art name="megaphone" size={28} />}
              label="Новые акции"
              trailing="toggle"
              trailingContent={<Toggle defaultChecked />}
            />
            <ListRow
              leading={<Art name="clipboard" size={28} />}
              label="Проверка работ"
              trailing="toggle"
              trailingContent={<Toggle defaultChecked />}
            />
          </SettingsSection>
        </div>
      </Gallery>

      <Gallery id="section-header" name="SectionHeader">
        <div className="max-w-reading">
          <SectionHeader title="Ближайшее" action={{ href: '/volunteer' }} className="mt-0" />
          <SectionHeader title="Для тебя" overline="Суббота, 19 декабря" />
          <SectionHeader title="Мои работы" action={{ href: '/projects', label: 'Все работы' }} />
        </div>
      </Gallery>

      <Gallery id="summary-card" name="SummaryCard">
        <div className="grid gap-4 md:grid-cols-2">
          <Demo caption="подтверждённые часы + ожидающие (lilac-2)">
            <SummaryCard
              value={24}
              unit="ч"
              label="волонтёрства"
              progress={{ value: 24, pending: 3, max: 40, caption: 'Ждёт подтверждения: 3 ч' }}
              stats={[
                { label: 'Акции', value: 9 },
                { label: 'Работы', value: 4 },
                { label: 'Грамоты', value: 5 },
              ]}
              action={<TextLink href="/me">Все часы</TextLink>}
            />
          </Demo>
          <Demo caption="новый ученик">
            <SummaryCard
              value={0}
              unit="ч"
              label="волонтёрства"
              progress={{ value: 0, max: 10, caption: 'Первая акция — и здесь появятся часы.' }}
              stats={[
                { label: 'Акции', value: 0 },
                { label: 'Работы', value: 0 },
                { label: 'Грамоты', value: 0 },
              ]}
            />
          </Demo>
        </div>
      </Gallery>

      <Gallery id="ring" name="Ring">
        <div className="flex flex-wrap items-start gap-8">
          <Ring value={0} max={30} label="Места" />
          <Ring value={28} max={30} label="Места" />
          <Ring value={30} max={30} label="Места" />
          <Ring value={12} max={20} size={76} label="Часы" />
          <Ring value={20} max={20} size={76} label="Часы" />
          <Ring value={3} max={5} size={76} label="Шаги" center="3/5" />
        </div>
      </Gallery>

      <Gallery id="progress-bar" name="ProgressBar">
        <div className="flex max-w-reading flex-col gap-5">
          <Demo caption="value 0 / 40 / 100">
            <div className="flex flex-col gap-3">
              <ProgressBar value={0} label="Загрузка файла" />
              <ProgressBar value={40} label="Загрузка файла" />
              <ProgressBar value={100} label="Загрузка файла" />
            </div>
          </Demo>
          <Demo caption="pending (lilac-2): 24 подтверждено + 3 ждут из 40">
            <ProgressBar value={24} pending={3} max={40} label="Часы волонтёрства" />
          </Demo>
          <Demo caption="size={4} (в строках)">
            <ProgressBar value={60} size={4} label="Загрузка файла" />
          </Demo>
          <Demo caption="indeterminate (при reduced motion — половина и «Загрузка…»)">
            <ProgressBar indeterminate label="Загрузка файла" />
          </Demo>
        </div>
      </Gallery>

      <Gallery id="activity-strip" name="ActivityStrip">
        <div className="flex max-w-column flex-col gap-6">
          <Demo caption="href + today (кольцо вокруг запланированного дня)">
            <ActivityStrip days={WEEK} today="2026-12-17" title="На этой неделе: 3" href="/volunteer" />
          </Demo>
          <Demo caption="без ссылки, today = день без событий">
            <ActivityStrip days={WEEK} today="2026-12-16" title="На этой неделе: 3" />
          </Demo>
        </div>
      </Gallery>

      <Gallery id="tag" name="Tag">
        <Demo caption='на белом: tone="skill", "quiet" (+ glyph)'>
          <div className="flex flex-wrap items-center gap-2">
            <Tag label="Проект" />
            <Tag label="+3 ч" />
            <Tag tone="quiet" label="Офлайн" />
            <Tag tone="quiet" glyph="clock" label="Регистрация до 18 дек" />
          </div>
        </Demo>
        <Demo caption='на mist: tone="swap"'>
          <MistPanel className="flex flex-wrap items-center gap-2">
            <Tag tone="swap" label="Дизайнер · 1" />
            <Tag tone="swap" label="Фронтенд · 2" />
          </MistPanel>
        </Demo>
        <Demo caption='на violet: tone="onViolet"'>
          <VioletPanel>
            <Tag tone="onViolet" label="BINOM School" />
            <Tag tone="onViolet" label="BI Group" />
          </VioletPanel>
        </Demo>
      </Gallery>

      <Gallery id="status-pill" name="StatusPill">
        {PILL_GROUPS.map((group) => (
          <Demo key={group.kind} caption={group.kind}>
            <div className="flex flex-wrap items-center gap-2">
              {group.pills.map((pill) => (
                <StatusPill key={`${pill.status}:${pill.label}`} {...pill} />
              ))}
            </div>
          </Demo>
        ))}
        <Demo caption='size="md"'>
          <div className="flex flex-wrap items-center gap-2">
            <StatusPill size="md" kind="work_status" status="submitted" label="На проверке" />
            <StatusPill size="md" kind="work_status" status="needs_revision" label="Нужна доработка" />
            <StatusPill size="md" kind="work_status" status="reviewed" label="Проверено" />
            <StatusPill size="md" kind="initiative_status" status="cancelled" label="Отменена" />
          </div>
        </Demo>
        <Demo caption="onViolet">
          <VioletPanel>
            <StatusPill onViolet kind="hackathon_status" status="registration_open" label="Регистрация открыта" />
            <StatusPill onViolet kind="hackathon_status" status="in_progress" label="Идёт" />
            <StatusPill onViolet kind="hackathon_status" status="judging" label="Итоги готовятся" />
            <StatusPill onViolet kind="hackathon_status" status="finished" label="Завершён" />
            <StatusPill onViolet kind="certificate_status" status="revoked" label="Сертификат отозван" />
          </VioletPanel>
        </Demo>
      </Gallery>

      <Gallery id="avatar" name="Avatar">
        <Demo caption="preset (safe) · 24 / 32 / 40 / 56 / 96 / 160">
          <div className="flex flex-wrap items-end gap-4">
            {PRESETS.map(({ size, preset }) => (
              <Avatar key={size} name="Аружан С." preset={preset} size={size} />
            ))}
          </div>
        </Demo>
        <Demo caption="инициалы">
          <div className="flex flex-wrap items-end gap-4">
            {NAMES.map(({ size, name }) => (
              <Avatar key={size} name={name} size={size} />
            ))}
          </div>
        </Demo>
        <Demo caption="decorative: имя напечатано рядом">
          <span className="flex items-center gap-2 text-small text-muted">
            <Avatar name="Г. Сериковна" size={24} decorative />
            Г. Сериковна
          </span>
        </Demo>
      </Gallery>

      <Gallery id="avatar-stack" name="AvatarStack">
        <div className="flex flex-wrap items-center gap-8">
          <Demo caption="6 человек → 4 + «+2»">
            <AvatarStack people={TEAM} />
          </Demo>
          <Demo caption="size={24}, 3 человека">
            <AvatarStack people={TEAM.slice(0, 3)} size={24} />
          </Demo>
          <Demo caption="size={40}, загружено 4 из 12">
            <AvatarStack people={TEAM.slice(0, 4)} total={12} size={40} />
          </Demo>
        </div>
      </Gallery>

      <Gallery id="stat-tile" name="StatTile">
        <div className="grid gap-4 md:grid-cols-2">
          <StatTile value="1 240" label="Ученики" delta="+12 за неделю" art="gradcap" />
          <Card tone="violet" padding={24}>
            <StatTile value={24} label="Часы волонтёрства" onViolet />
          </Card>
        </div>
      </Gallery>

      <Gallery id="data-table" name="DataTable">
        <div className="flex flex-col gap-4 rounded-card bg-mist p-4">
          <DataTable
            caption="Школы"
            rows={SCHOOLS}
            rowKey={(r) => r.id}
            empty={null}
            columns={[
              {
                key: 'name',
                header: 'Название',
                rowHeader: true,
                cell: (r) => <TextLink href="#data-table">{r.name}</TextLink>,
              },
              { key: 'city', header: 'Город', cell: (r) => r.city },
              { key: 'students', header: 'Ученики', numeric: true, cell: (r) => r.students },
              {
                key: 'actions',
                header: 'Действия',
                actions: true,
                cell: () => (
                  <Button variant="ghost" size="sm">
                    Изменить
                  </Button>
                ),
              },
            ]}
          />
          <DataTable
            caption="Пустая таблица"
            rows={[]}
            rowKey={String}
            columns={[]}
            empty={<EmptyState size="section" art="envelope" title="Кодов ещё нет" />}
          />
        </div>
      </Gallery>
    </div>
  )
}
