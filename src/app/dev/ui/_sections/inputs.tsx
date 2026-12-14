'use client'

import { useState, type ReactNode } from 'react'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import { ChoiceTile } from '@/components/ui/choice-tile'
import { Chip } from '@/components/ui/chip'
import { ChipGroup } from '@/components/ui/chip-group'
import { DateTimeField } from '@/components/ui/date-time-field'
import { IconButton } from '@/components/ui/icon-button'
import { NumberTile } from '@/components/ui/number-tile'
import { OptionRow } from '@/components/ui/option-row'
import { RepsPattern } from '@/components/ui/reps-pattern'
import { SearchField } from '@/components/ui/search-field'
import { SegmentedControl } from '@/components/ui/segmented-control'
import { StepProgress } from '@/components/ui/step-progress'
import { Stepper } from '@/components/ui/stepper'
import { TextArea } from '@/components/ui/text-area'
import { TextField } from '@/components/ui/text-field'
import { Toggle } from '@/components/ui/toggle'
import type { ArtName } from '@/config/art'
import { cn } from '@/lib/cn'

// Dev-only gallery (P1 §6.4): sample content is hard-coded Russian (Kazakh where it tests wrapping).

const GRID = 'grid gap-x-6 gap-y-8 md:grid-cols-2'

function Section({ id, title, children }: { id: string; title: string; children: ReactNode }) {
  return (
    <section data-testid={`gallery-${id}`} aria-labelledby={`gallery-${id}-title`} className="flex flex-col gap-6">
      <h2 id={`gallery-${id}-title`} className="text-heading">
        {title}
      </h2>
      {children}
    </section>
  )
}

function State({ label, children, className }: { label: string; children: ReactNode; className?: string }) {
  return (
    <div className={cn('flex min-w-0 flex-col gap-3', className)}>
      <p className="text-small-strong text-muted">{label}</p>
      {children}
    </div>
  )
}

function OnViolet({ children }: { children: ReactNode }) {
  return (
    <div data-surface="violet" className="relative isolate overflow-hidden rounded-card bg-violet p-6">
      <RepsPattern scale="sm" />
      {children}
    </div>
  )
}

function Question({ legend, children, className }: { legend: string; children: ReactNode; className?: string }) {
  return (
    <fieldset className={cn('flex min-w-0 flex-col gap-3', className)}>
      <legend className="mb-3 text-body-strong">{legend}</legend>
      {children}
    </fieldset>
  )
}

/* ── SegmentedControl ─────────────────────────────────────────────── */

function SegmentedControlDemo() {
  const [list, setList] = useState('all')
  const [format, setFormat] = useState('offline')
  const [tab, setTab] = useState('works')
  const [section, setSection] = useState('volunteer')
  return (
    <Section id="segmented-control" title="SegmentedControl">
      <div className={GRID}>
        <State label="Вкладки (tabs) · md, со своей панелью">
          <SegmentedControl
            semantics="tabs"
            aria-label="Список акций"
            panelId="gallery-actions-panel"
            options={[
              { value: 'all', label: 'Все' },
              { value: 'mine', label: 'Мои', count: 3 },
            ]}
            value={list}
            onChange={setList}
          />
          <div
            role="tabpanel"
            id="gallery-actions-panel"
            aria-labelledby={`gallery-actions-panel-tab-${list}`}
            className="rounded-card bg-mist p-4 text-body"
          >
            {list === 'all' ? 'Сегодня, эта неделя, позже.' : 'Скоро, ждут подтверждения, прошли.'}
          </div>
        </State>
        <State label="Радио (radio) · md, три варианта">
          <SegmentedControl
            semantics="radio"
            aria-label="Формат"
            name="gallery-format"
            options={[
              { value: 'offline', label: 'Офлайн' },
              { value: 'online', label: 'Онлайн' },
              { value: 'hybrid', label: 'Гибрид' },
            ]}
            value={format}
            onChange={setFormat}
          />
        </State>
        <State label="sm · со счётчиками">
          <SegmentedControl
            semantics="tabs"
            size="sm"
            aria-label="Раздел профиля"
            options={[
              { value: 'works', label: 'Работы', count: 7 },
              { value: 'teams', label: 'Команды', count: 2 },
            ]}
            value={tab}
            onChange={setTab}
          />
        </State>
        <State label="Четыре варианта, длинные подписи переносятся (KK)">
          <div lang="kk">
            <SegmentedControl
              semantics="radio"
              aria-label="Бөлім"
              options={[
                { value: 'volunteer', label: 'Волонтерлік' },
                { value: 'projects', label: 'Жобалар мен зерттеулер' },
                { value: 'hackathons', label: 'Хакатондар' },
                { value: 'teams', label: 'Командалар' },
              ]}
              value={section}
              onChange={setSection}
            />
          </div>
        </State>
      </div>
    </Section>
  )
}

/* ── StepProgress ─────────────────────────────────────────────────── */

function StepProgressDemo() {
  const [step, setStep] = useState(2)
  return (
    <Section id="step-progress" title="StepProgress">
      <div className={GRID}>
        <State label="На белом · шаг 2 из 6">
          <StepProgress total={6} current={2} />
        </State>
        <State label="На белом · последний шаг">
          <StepProgress total={4} current={4} />
        </State>
        <State label="На фиолетовом · шаг 3 из 5">
          <OnViolet>
            <StepProgress tone="onViolet" total={5} current={3} />
          </OnViolet>
        </State>
        <State label="Интерактивно">
          <StepProgress total={6} current={step} />
          <div className="flex gap-3">
            <Button variant="soft" size="sm" disabled={step <= 1} onClick={() => setStep((s) => s - 1)}>
              Назад
            </Button>
            <Button variant="soft" size="sm" disabled={step >= 6} onClick={() => setStep((s) => s + 1)}>
              Далее
            </Button>
          </div>
        </State>
      </div>
    </Section>
  )
}

/* ── TextField ────────────────────────────────────────────────────── */

function TextFieldDemo() {
  const [title, setTitle] = useState('Как мы очистили берег Есиля')
  return (
    <Section id="text-field" title="TextField">
      <div className={GRID}>
        <State label="По умолчанию · пусто">
          <TextField label="Имя" placeholder="Например, Аружан" autoComplete="given-name" enterKeyHint="next" />
        </State>
        <State label="Заполнено, с подсказкой">
          <TextField
            label="Фамилия"
            defaultValue="Серикова"
            autoComplete="family-name"
            hint="В профиле покажем только первую букву фамилии."
          />
        </State>
        <State label="Необязательное">
          <TextField label="Отчество" optional autoComplete="additional-name" />
        </State>
        <State label="Ошибка">
          <TextField
            label="Почта"
            type="email"
            inputMode="email"
            autoComplete="email"
            defaultValue="aruzhan@"
            error="Введите почту в формате name@example.com"
          />
        </State>
        <State label="Пароль · показать и скрыть">
          <TextField label="Пароль" type="password" autoComplete="current-password" defaultValue="qadam-demo" />
        </State>
        <State label="Отключено">
          <TextField label="Школа" defaultValue="BINOM School" disabled />
        </State>
        <State label="Только чтение">
          <TextField label="Код школы" defaultValue="BINOM1" readOnly />
        </State>
        <State label="xl · один вопрос на экран">
          <TextField label="Как тебя зовут?" size="xl" placeholder="Имя" autoComplete="given-name" />
        </State>
        <State label="Префикс и суффикс">
          <TextField label="Телефон" type="tel" inputMode="tel" autoComplete="tel-national" prefix="+7" />
          <TextField label="Часов за неделю" inputMode="numeric" defaultValue="3" suffix="ч" />
        </State>
        <State label="Счётчик (5–160 символов)">
          <TextField label="Название работы" counter={160} value={title} onChange={(e) => setTitle(e.target.value)} />
        </State>
      </div>
    </Section>
  )
}

/* ── TextArea ─────────────────────────────────────────────────────── */

const LONG_TEXT =
  'Собираем пластик и бумагу на берегу реки. Перчатки и мешки выдадим на месте.\n\n' +
  'Возьми воду, удобную обувь и головной убор. Встречаемся у главного входа в парк в 10:00, ' +
  'заканчиваем к 13:00. Если пойдёт дождь, перенесём на воскресенье и напишем в Telegram.\n\n' +
  'Координатор — Аружан С. Вопросы можно задать в комментариях к акции.'

function TextAreaDemo() {
  const [description, setDescription] = useState('')
  return (
    <Section id="text-area" title="TextArea">
      <div className={GRID}>
        <State label="Пусто · счётчик 5000">
          <TextArea
            label="Описание"
            placeholder="Что делаем, что взять"
            counter={5000}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
          />
        </State>
        <State label="Заполнено · растёт до 320 px, потом прокрутка">
          <TextArea label="Описание акции" defaultValue={LONG_TEXT} counter={5000} />
        </State>
        <State label="Ошибка">
          <TextArea
            label="Комментарий для ученика"
            hint="Ученик увидит его вместе с решением."
            error="Напишите, что исправить в работе."
          />
        </State>
        <State label="Отключено">
          <TextArea label="Заметка" defaultValue="Сильная команда, нужен дизайнер." disabled />
        </State>
      </div>
    </Section>
  )
}

/* ── SearchField ──────────────────────────────────────────────────── */

const SCHOOLS = [
  'BINOM School',
  'BINOM School-лицей имени Абая',
  'Назарбаев Интеллектуальная школа',
  'Школа-гимназия № 54',
  'Лицей № 15',
  'Экономический лицей',
  'Школа «Мирас»',
  'Haileybury Astana',
  'Школа-лицей № 72',
]

function SearchFieldDemo() {
  const [query, setQuery] = useState('')
  const [sent, setSent] = useState('')
  const results = sent ? SCHOOLS.filter((s) => s.toLowerCase().includes(sent.toLowerCase())) : []
  return (
    <Section id="search-field" title="SearchField">
      <div className={GRID}>
        <State label="md · фильтр справа, дебаунс 300 мс, число результатов">
          <SearchField
            value={query}
            onChange={setQuery}
            onDebouncedChange={setSent}
            resultCount={sent ? results.length : undefined}
            placeholder="Название школы"
            trailing={<IconButton glyph="filter" label="Фильтры" />}
          />
          <p className="text-small text-muted">Ушло после паузы: «{sent}»</p>
          {sent && (
            <ul className="flex flex-col gap-1">
              {results.map((s) => (
                <li key={s} className="text-body">
                  {s}
                </li>
              ))}
            </ul>
          )}
        </State>
        <State label="lg · пусто">
          <SearchField size="lg" placeholder="Имя, код купона или начало почты" />
        </State>
        <State label="md · заполнено">
          <SearchField defaultValue="экология" placeholder="Поиск по акциям" />
        </State>
      </div>
    </Section>
  )
}

/* ── DateTimeField ────────────────────────────────────────────────── */

function DateTimeFieldDemo() {
  return (
    <Section id="date-time-field" title="DateTimeField">
      <div className={GRID}>
        <State label="Дата">
          <DateTimeField type="date" label="Дата" defaultValue="2026-12-14" />
        </State>
        <State label="Время · пусто">
          <DateTimeField type="time" label="Начало" />
        </State>
        <State label="Пара: дата и время (столбиком меньше 360 px)">
          <DateTimeField
            start={{ type: 'date', label: 'Дата', defaultValue: '2026-12-20' }}
            end={{ type: 'time', label: 'Начало', defaultValue: '10:00' }}
          />
        </State>
        <State label="Диапазон дат с легендой">
          <DateTimeField
            legend="Даты"
            start={{ type: 'date', label: 'С', defaultValue: '2026-12-20' }}
            end={{ type: 'date', label: 'По', defaultValue: '2026-12-21' }}
          />
        </State>
        <State label="Ошибка">
          <DateTimeField
            type="date"
            label="Дата защиты"
            defaultValue="2027-01-10"
            error="Дата защиты не может быть в будущем."
          />
        </State>
        <State label="Отключено">
          <DateTimeField type="time" label="Конец" defaultValue="13:00" disabled />
        </State>
      </div>
    </Section>
  )
}

/* ── Stepper ──────────────────────────────────────────────────────── */

function StepperDemo() {
  const [hours, setHours] = useState(3)
  const [places, setPlaces] = useState(30)
  return (
    <Section id="stepper" title="Stepper">
      <div className={GRID}>
        <State label="Часы · 1–12">
          <Stepper label="Часов за участие" value={hours} onChange={setHours} min={1} max={12} unit="ч" />
        </State>
        <State label="Места · 1–500">
          <Stepper label="Мест" value={places} onChange={setPlaces} min={1} max={500} unit="мест" />
        </State>
        <State label="На нижней границе (− отключён)">
          <Stepper label="Дизайнер" defaultValue={1} min={1} max={3} />
        </State>
        <State label="Отключено">
          <Stepper label="Размер команды" defaultValue={4} min={2} max={6} disabled />
        </State>
      </div>
    </Section>
  )
}

/* ── Toggle ───────────────────────────────────────────────────────── */

function ToggleRow({ id, label, children }: { id: string; label: string; children: ReactNode }) {
  return (
    <div className="flex min-h-14 items-center justify-between gap-4">
      <span id={id} className="text-body">
        {label}
      </span>
      {children}
    </div>
  )
}

function ToggleDemo() {
  const [waitlist, setWaitlist] = useState(true)
  const [committee, setCommittee] = useState(false)
  return (
    <Section id="toggle" title="Toggle">
      <div className={GRID}>
        <State label="Выключен и включён">
          <div className="flex items-center gap-6">
            <Toggle label="Звук" />
            <Toggle label="Автопереход к камере" defaultChecked />
          </div>
        </State>
        <State label="Отключено">
          <div className="flex items-center gap-6">
            <Toggle label="Звук" disabled />
            <Toggle label="Автопереход к камере" defaultChecked disabled />
          </div>
        </State>
        <State label="В строке: подпись строки называет переключатель" className="md:col-span-2">
          <div className="flex max-w-reading flex-col">
            <ToggleRow id="gallery-toggle-waitlist" label="Лист ожидания">
              <Toggle aria-labelledby="gallery-toggle-waitlist" checked={waitlist} onCheckedChange={setWaitlist} />
            </ToggleRow>
            <ToggleRow id="gallery-toggle-committee" label="Показывать приёмным комиссиям">
              <Toggle aria-labelledby="gallery-toggle-committee" checked={committee} onCheckedChange={setCommittee} />
            </ToggleRow>
          </div>
        </State>
      </div>
    </Section>
  )
}

/* ── Checkbox ─────────────────────────────────────────────────────── */

const STUDENTS = ['Аружан С.', 'Данияр К.', 'Мадина Т.']

function CheckboxDemo() {
  const [adult, setAdult] = useState(false)
  const [picked, setPicked] = useState<string[]>(['Аружан С.'])
  const all = picked.length === STUDENTS.length
  const some = picked.length > 0 && !all
  return (
    <Section id="checkbox" title="Checkbox">
      <div className={GRID}>
        <State label="Не отмечен и отмечен">
          <div className="flex flex-col">
            <Checkbox label="Взрослый будет на месте" checked={adult} onChange={(e) => setAdult(e.target.checked)} />
            <Checkbox label="Согласие родителей получено" defaultChecked />
          </div>
        </State>
        <State label="Частично (indeterminate)">
          <div className="flex flex-col">
            <Checkbox
              label="Все ученики"
              checked={all}
              indeterminate={some}
              onChange={() => setPicked(all ? [] : STUDENTS)}
            />
            <div className="flex flex-col pl-9">
              {STUDENTS.map((name) => (
                <Checkbox
                  key={name}
                  label={name}
                  checked={picked.includes(name)}
                  onChange={(e) => setPicked((p) => (e.target.checked ? [...p, name] : p.filter((n) => n !== name)))}
                />
              ))}
            </div>
          </div>
        </State>
        <State label="Отключено">
          <div className="flex flex-col">
            <Checkbox label="Не отмечен" disabled />
            <Checkbox label="Отмечен" defaultChecked disabled />
          </div>
        </State>
        <State label="Ссылки в подписи остаются ссылками">
          <Checkbox
            label={
              <>
                Принимаю{' '}
                <a href="/terms" className="font-semibold text-violet underline-offset-4 hover:underline">
                  условия
                </a>{' '}
                и{' '}
                <a href="/privacy" className="font-semibold text-violet underline-offset-4 hover:underline">
                  политику конфиденциальности
                </a>
              </>
            }
          />
        </State>
      </div>
    </Section>
  )
}

/* ── OptionRow ────────────────────────────────────────────────────── */

const ROLES: { value: string; label: string; art: ArtName }[] = [
  { value: 'student', label: 'Ученик', art: 'gradcap' },
  { value: 'teacher', label: 'Учитель', art: 'clipboard' },
  { value: 'committee', label: 'Приёмная комиссия', art: 'search-speech' },
]

function OptionRowDemo() {
  const [signature, setSignature] = useState('pseudonym')
  const [role, setRole] = useState('student')
  const [grades, setGrades] = useState<string[]>(['7'])
  const toggleGrade = (g: string) => setGrades((p) => (p.includes(g) ? p.filter((x) => x !== g) : [...p, g]))
  return (
    <Section id="option-row" title="OptionRow">
      <div className={GRID}>
        <Question legend="Как подписывать твои работы?">
          <OptionRow
            type="radio"
            name="gallery-signature"
            inputValue="pseudonym"
            label="Псевдоним"
            description="qadam-k7m2p"
            tag="Рекомендуем"
            checked={signature === 'pseudonym'}
            onChange={() => setSignature('pseudonym')}
          />
          <OptionRow
            type="radio"
            name="gallery-signature"
            inputValue="display"
            label="Аружан С."
            description="Имя и первая буква фамилии"
            checked={signature === 'display'}
            onChange={() => setSignature('display')}
          />
          <OptionRow
            type="radio"
            name="gallery-signature"
            inputValue="anonymous"
            label="Анонимно"
            description="На витрине: «Автор скрыт»"
            checked={signature === 'anonymous'}
            onChange={() => setSignature('anonymous')}
          />
        </Question>
        <Question legend="Кто вы?">
          {ROLES.map((r) => (
            <OptionRow
              key={r.value}
              type="radio"
              name="gallery-role"
              inputValue={r.value}
              label={r.label}
              art={r.art}
              checked={role === r.value}
              onChange={() => setRole(r.value)}
            />
          ))}
        </Question>
        <Question legend="Кто может записаться">
          {[
            { g: '7', n: 64 },
            { g: '8', n: 58 },
            { g: '9', n: 61 },
          ].map(({ g, n }) => (
            <OptionRow
              key={g}
              type="checkbox"
              name="gallery-grades"
              inputValue={g}
              label={`${g} класс`}
              value={`${n} учеников`}
              checked={grades.includes(g)}
              onChange={() => toggleGrade(g)}
            />
          ))}
        </Question>
        <Question legend="Отключено">
          <OptionRow
            type="radio"
            name="gallery-disabled"
            label="Школа и витрина"
            description="Нужно одобрение завуча"
            disabled
          />
          <OptionRow type="checkbox" label="11 класс" value="0 учеников" disabled defaultChecked />
        </Question>
      </div>
    </Section>
  )
}

/* ── ChoiceTile ───────────────────────────────────────────────────── */

const CATEGORIES: { value: string; label: string; art: ArtName }[] = [
  { value: 'ecology', label: 'Экология', art: 'seedling' },
  { value: 'helping', label: 'Помощь людям', art: 'lifering' },
  { value: 'science', label: 'Наука и ресерч', art: 'lightbulb' },
  { value: 'it', label: 'IT и роботы', art: 'tablet' },
  { value: 'sport', label: 'Спорт', art: 'ball' },
  { value: 'education', label: 'Образование и наставничество', art: 'book' },
]

function ChoiceTileDemo() {
  const [interests, setInterests] = useState<string[]>(['ecology', 'it'])
  const [kind, setKind] = useState('project')
  const [category, setCategory] = useState('media')
  const toggle = (v: string) => setInterests((p) => (p.includes(v) ? p.filter((x) => x !== v) : [...p, v]))
  return (
    <Section id="choice-tile" title="ChoiceTile">
      <div className={GRID}>
        <Question legend="Что тебе интересно? (row, multi)">
          <div className="grid grid-cols-2 gap-3">
            {CATEGORIES.map((c) => (
              <ChoiceTile
                key={c.value}
                variant="row"
                multi
                name="gallery-interests"
                value={c.value}
                label={c.label}
                art={c.art}
                selected={interests.includes(c.value)}
                onChange={() => toggle(c.value)}
              />
            ))}
          </div>
        </Question>
        <Question legend="Что публикуешь? (stack, single)">
          <div className="grid grid-cols-2 gap-3">
            <ChoiceTile
              variant="stack"
              name="gallery-kind"
              value="project"
              label="Проект"
              art="rocket"
              selected={kind === 'project'}
              onChange={() => setKind('project')}
            />
            <ChoiceTile
              variant="stack"
              name="gallery-kind"
              value="research"
              label="Ресерч"
              art="search-speech"
              selected={kind === 'research'}
              onChange={() => setKind('research')}
            />
          </div>
        </Question>
        <Question legend="Категория (row, single)">
          <div className="grid grid-cols-2 gap-3">
            <ChoiceTile
              variant="row"
              name="gallery-category"
              value="media"
              label="Медиа"
              art="megaphone"
              selected={category === 'media'}
              onChange={() => setCategory('media')}
            />
            <ChoiceTile
              variant="row"
              name="gallery-category"
              value="city"
              label="Город и сообщество"
              art="globe"
              selected={category === 'city'}
              onChange={() => setCategory('city')}
            />
          </div>
        </Question>
        <Question legend="Отключено">
          <div className="grid grid-cols-2 gap-3">
            <ChoiceTile variant="row" label="Здоровье" art="stethoscope" disabled />
            <ChoiceTile variant="stack" label="Предпринимательство" art="chart-card" multi defaultChecked disabled />
          </div>
        </Question>
      </div>
    </Section>
  )
}

/* ── NumberTile ───────────────────────────────────────────────────── */

function NumberTileDemo() {
  const [mark, setMark] = useState(5)
  const [grade, setGrade] = useState(9)
  return (
    <Section id="number-tile" title="NumberTile">
      <div className={GRID}>
        <State label="lg · оценки 1–5">
          <fieldset role="radiogroup" className="min-w-0">
            <legend className="mb-3 text-body-strong">Оценка</legend>
            <div className="grid grid-cols-5 gap-2">
              {[1, 2, 3, 4, 5].map((n) => (
                <NumberTile
                  key={n}
                  name="gallery-mark"
                  value={n}
                  ariaLabel={`Оценка ${n}`}
                  selected={mark === n}
                  onChange={() => setMark(n)}
                />
              ))}
            </div>
          </fieldset>
        </State>
        <State label="sm · классы 5–11">
          <fieldset role="radiogroup" className="min-w-0">
            <legend className="mb-3 text-body-strong">В каком ты классе?</legend>
            <div className="grid grid-cols-7 gap-1">
              {[5, 6, 7, 8, 9, 10, 11].map((n) => (
                <NumberTile
                  key={n}
                  size="sm"
                  name="gallery-grade"
                  value={n}
                  ariaLabel={`${n} класс`}
                  selected={grade === n}
                  onChange={() => setGrade(n)}
                />
              ))}
            </div>
          </fieldset>
        </State>
        <State label="Отключено">
          <div className="grid grid-cols-5 gap-2">
            <NumberTile value={4} ariaLabel="Оценка 4" disabled />
            <NumberTile value={5} ariaLabel="Оценка 5" disabled defaultChecked />
          </div>
        </State>
      </div>
    </Section>
  )
}

/* ── Chip ─────────────────────────────────────────────────────────── */

function ChipDemo() {
  const [online, setOnline] = useState(true)
  const [offline, setOffline] = useState(false)
  const [removed, setRemoved] = useState(false)
  return (
    <Section id="chip" title="Chip">
      <div className={GRID}>
        <State label="toggle · обычный, выбранный, со счётчиком и глифом">
          <div className="flex flex-wrap gap-2">
            <Chip label="Офлайн" selected={offline} onClick={() => setOffline((v) => !v)} />
            <Chip label="Онлайн" selected={online} onClick={() => setOnline((v) => !v)} />
            <Chip label="Есть места" count={12} />
            <Chip label="Эта неделя" glyph="calendar" />
            <Chip label="Отключено" disabled />
          </div>
        </State>
        <State label="filterTrigger · без фильтров и с тремя">
          <div className="flex flex-wrap gap-2">
            <Chip as="filterTrigger" />
            <Chip as="filterTrigger" count={3} />
          </div>
        </State>
        <State label="radio · внутри группы">
          <div role="radiogroup" aria-label="Формат" className="flex flex-wrap gap-2">
            <Chip as="radio" name="gallery-chip-radio" value="offline" label="Офлайн" defaultChecked />
            <Chip as="radio" name="gallery-chip-radio" value="online" label="Онлайн" />
            <Chip as="radio" name="gallery-chip-radio" value="hybrid" label="Гибрид" disabled />
          </div>
        </State>
        <State label="link · текущий раздел и другой">
          <div className="flex flex-wrap gap-2">
            <Chip as="link" href="#gallery-chip-title" label="Все" selected />
            <Chip as="link" href="#gallery-chip-title" label="Проекты" />
          </div>
        </State>
        <State label="removable · убирает фильтр целиком">
          <div className="flex flex-wrap gap-2">
            {!removed && <Chip removable label="Офлайн" onClick={() => setRemoved(true)} />}
            <Chip removable selected label="Эта неделя" />
            {removed && (
              <Button variant="ghost" size="sm" onClick={() => setRemoved(false)}>
                Вернуть
              </Button>
            )}
          </div>
        </State>
      </div>
    </Section>
  )
}

/* ── ChipGroup ────────────────────────────────────────────────────── */

const SHOWCASE = ['Все', 'Проекты', 'Ресерчи', 'Волонтёрство', 'Хакатоны']
const TAGS = ['Экология', 'Наука', 'IT', 'Спорт', 'Медиа', 'Город']
const QUICK = ['Эта неделя', 'Офлайн', 'Онлайн', 'Есть места', 'Гибрид', 'Для 7–9 классов']
const ACTIVE = ['Офлайн', 'Эта неделя', 'Есть места']

function ChipGroupDemo() {
  const [showcase, setShowcase] = useState('Все')
  const [tags, setTags] = useState<string[]>(['Экология'])
  const [quick, setQuick] = useState<string[]>(['Офлайн'])
  const [active, setActive] = useState(ACTIVE)
  const flip = (list: string[], v: string) => (list.includes(v) ? list.filter((x) => x !== v) : [...list, v])
  return (
    <Section id="chip-group" title="ChipGroup">
      <div className={GRID}>
        <State label="single · wrap (radiogroup)">
          <ChipGroup selection="single" legend="Раздел витрины">
            {SHOWCASE.map((s) => (
              <Chip
                key={s}
                as="radio"
                name="gallery-showcase"
                value={s}
                label={s}
                selected={showcase === s}
                onChange={() => setShowcase(s)}
              />
            ))}
          </ChipGroup>
        </State>
        <State label="multi · wrap (aria-pressed)">
          <ChipGroup selection="multi" legend="Теги">
            {TAGS.map((tag) => (
              <Chip key={tag} label={tag} selected={tags.includes(tag)} onClick={() => setTags((p) => flip(p, tag))} />
            ))}
          </ChipGroup>
        </State>
        <State label="scroll · строка фильтров во всю ширину (snap, края затухают)" className="md:col-span-2">
          <div className="max-w-column overflow-hidden rounded-card bg-white py-2 inset-ring inset-ring-line">
            <ChipGroup selection="multi" layout="scroll" legend="Быстрые фильтры">
              <Chip as="filterTrigger" count={quick.length} />
              {QUICK.map((q) => (
                <Chip key={q} label={q} selected={quick.includes(q)} onClick={() => setQuick((p) => flip(p, q))} />
              ))}
            </ChipGroup>
          </div>
        </State>
        <State label="none · активные фильтры" className="md:col-span-2">
          <ChipGroup selection="none" legend="Активные фильтры">
            {active.map((a) => (
              <Chip key={a} removable label={a} onClick={() => setActive((p) => p.filter((x) => x !== a))} />
            ))}
            {active.length < ACTIVE.length && (
              <Button variant="ghost" size="sm" onClick={() => setActive(ACTIVE)}>
                Сбросить
              </Button>
            )}
          </ChipGroup>
        </State>
      </div>
    </Section>
  )
}

/** Inputs and selection of the generic kit (docs/02 §5.3.7–8, §5.5): every component with its states. */
export function InputsSection() {
  return (
    <div className="flex flex-col gap-16">
      <SegmentedControlDemo />
      <StepProgressDemo />
      <TextFieldDemo />
      <TextAreaDemo />
      <SearchFieldDemo />
      <DateTimeFieldDemo />
      <StepperDemo />
      <ToggleDemo />
      <CheckboxDemo />
      <OptionRowDemo />
      <ChoiceTileDemo />
      <NumberTileDemo />
      <ChipDemo />
      <ChipGroupDemo />
    </div>
  )
}
