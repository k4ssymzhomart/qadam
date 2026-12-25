'use client'

import { useTranslations } from 'next-intl'
import { useId, useState, type ReactNode } from 'react'
import { Button } from '@/components/ui/button'
import { ConfirmSheet } from '@/components/ui/confirm-sheet'
import { Dialog } from '@/components/ui/dialog'
import { EmptyState } from '@/components/ui/empty-state'
import { ErrorSummary } from '@/components/ui/error-summary'
import { HeroBlock } from '@/components/ui/hero-block'
import { IconButton } from '@/components/ui/icon-button'
import { Menu } from '@/components/ui/menu'
import { Notice } from '@/components/ui/notice'
import { PromoCard } from '@/components/ui/promo-card'
import { Sheet } from '@/components/ui/sheet'
import { Skeleton } from '@/components/ui/skeleton'
import { StatusScreen } from '@/components/ui/status-screen'
import { ToastProvider, Toaster, useToast } from '@/components/ui/toast'

// Dev-only gallery (404 in production): sample content may be hard-coded here (P1 §6.4).

function GallerySection({ name, testId, children }: { name: string; testId: string; children: ReactNode }) {
  const headingId = useId()
  return (
    <section data-testid={`gallery-${testId}`} aria-labelledby={headingId} className="flex flex-col gap-4">
      <h2 id={headingId} className="text-heading">
        {name}
      </h2>
      {children}
    </section>
  )
}

function Row({ children }: { children: ReactNode }) {
  return <div className="flex flex-wrap items-start gap-3">{children}</div>
}

function Caption({ children }: { children: ReactNode }) {
  return <p className="text-small text-muted">{children}</p>
}

const wait = (ms: number) => new Promise<void>((resolve) => window.setTimeout(resolve, ms))

function HeroBlockDemo() {
  const header = (
    <div className="flex min-h-11 items-center px-3">
      <IconButton glyph="back" label="Назад" variant="onViolet" />
    </div>
  )
  return (
    <GallerySection name="HeroBlock" testId="hero-block">
      <Caption>Только до 1200 px: в галерее `lg:flex` показывает карточку планшета и на десктопе.</Caption>
      <div className="grid gap-6 md:grid-cols-2">
        <HeroBlock art="rocket" size="hero" header={header} className="lg:flex" data-testid="hero-demo" />
        <HeroBlock art="plan" size="compact" className="lg:flex" />
        <HeroBlock art="rocket" size="hero" loading className="lg:flex" />
        <HeroBlock art="hourglass" size="compact" anchor="bottom" loading className="lg:flex" />
      </div>
    </GallerySection>
  )
}

function SheetDemo() {
  const [open, setOpen] = useState<'auto' | 'tall' | null>(null)
  const close = () => setOpen(null)
  return (
    <GallerySection name="Sheet" testId="sheet">
      <Caption>Снизу до 768 px, диалогом с 768 px.</Caption>
      <Row>
        <Button variant="soft" size="md" onClick={() => setOpen('auto')} data-testid="open-sheet-auto">
          Sheet auto
        </Button>
        <Button variant="soft" size="md" onClick={() => setOpen('tall')} data-testid="open-sheet-tall">
          Sheet tall
        </Button>
      </Row>
      <Sheet
        open={open === 'auto'}
        onClose={close}
        art="megaphone"
        title="Предложить акцию?"
        description="Учитель посмотрит её до публикации. Обычно это занимает день."
        footer={
          <>
            <Button size="lg" block onClick={close}>
              Предложить акцию
            </Button>
            <Button variant="ghost" block onClick={close}>
              Отмена
            </Button>
          </>
        }
        data-testid="sheet-auto"
      />
      <Sheet
        open={open === 'tall'}
        onClose={close}
        size="tall"
        title="Фильтры"
        description="Покажем акции, которые подходят под все выбранные условия."
        footer={
          <div className="grid grid-cols-2 gap-3">
            <Button variant="soft" size="lg" block onClick={close}>
              Сбросить
            </Button>
            <Button size="lg" block onClick={close}>
              Показать 12
            </Button>
          </div>
        }
        data-testid="sheet-tall"
      >
        <div className="flex flex-col gap-3">
          {Array.from({ length: 14 }, (_, i) => (
            <p key={i} className="text-body">
              Направление {i + 1}: экология, наука, искусство, спорт.
            </p>
          ))}
        </div>
      </Sheet>
    </GallerySection>
  )
}

function DialogDemo() {
  const [open, setOpen] = useState<480 | 640 | null>(null)
  const close = () => setOpen(null)
  return (
    <GallerySection name="Dialog" testId="dialog">
      <Row>
        <Button variant="soft" size="md" onClick={() => setOpen(480)} data-testid="open-dialog-480">
          Dialog 480
        </Button>
        <Button variant="soft" size="md" onClick={() => setOpen(640)} data-testid="open-dialog-640">
          Dialog 640
        </Button>
      </Row>
      <Dialog
        open={open !== null}
        width={open ?? 480}
        onClose={close}
        title={open === 640 ? 'Грамота за субботник' : 'Пригласить в команду'}
        description="Ссылка работает 7 дней. Её можно отозвать в настройках команды."
        footer={
          <>
            <Button size="lg" block onClick={close}>
              Скопировать ссылку
            </Button>
            <Button variant="ghost" block onClick={close}>
              Закрыть
            </Button>
          </>
        }
        data-testid="dialog-demo"
      />
    </GallerySection>
  )
}

function ConfirmSheetDemo() {
  const [open, setOpen] = useState(false)
  return (
    <GallerySection name="ConfirmSheet" testId="confirm-sheet">
      <Row>
        <Button variant="soft" size="md" onClick={() => setOpen(true)} data-testid="open-confirm-sheet">
          Удалить работу
        </Button>
      </Row>
      <ConfirmSheet
        open={open}
        onClose={() => setOpen(false)}
        art="trash"
        title="Удалить работу?"
        body="Файлы и отзыв учителя удалятся. Это нельзя отменить."
        confirmLabel="Удалить работу"
        onConfirm={async () => {
          await wait(1500)
          setOpen(false)
        }}
        data-testid="confirm-sheet-demo"
      />
    </GallerySection>
  )
}

function MenuDemo() {
  const [sort, setSort] = useState('new')
  const [last, setLast] = useState('—')
  const sorts = [
    { key: 'new', label: 'Сначала новые' },
    { key: 'near', label: 'Ближайшие' },
    { key: 'free', label: 'Есть места' },
  ]
  const languages = [
    { key: 'ru', label: 'Русский', lang: 'ru', description: 'Русский' },
    { key: 'kk', label: 'Қазақша', lang: 'kk', description: 'Казахский' },
    { key: 'en', label: 'English', lang: 'en', description: 'Английский' },
  ]
  return (
    <GallerySection name="Menu" testId="menu">
      <Caption>Поповер с 768 px (стрелки, Home/End, Esc, поиск по первой букве), лист снизу до 768 px.</Caption>
      <Row>
        <Menu
          label="Действия с работой"
          items={[
            { key: 'share', label: 'Поделиться', onSelect: () => setLast('Поделиться') },
            { key: 'edit', label: 'Редактировать', onSelect: () => setLast('Редактировать') },
            { key: 'report', label: 'Пожаловаться', onSelect: () => setLast('Пожаловаться') },
          ]}
          trigger={(props) => <IconButton glyph="more" label="Ещё" variant="soft" {...props} />}
          data-testid="menu-actions"
        />
        <Menu
          label="Сортировка"
          align="start"
          items={sorts.map((s) => ({ ...s, selected: s.key === sort, onSelect: () => setSort(s.key) }))}
          trigger={(props) => (
            <Button variant="soft" size="md" iconRight="chevron-down" {...props}>
              {sorts.find((s) => s.key === sort)?.label}
            </Button>
          )}
          data-testid="menu-sort"
        />
        <Menu
          label="Язык интерфейса"
          side="top"
          align="start"
          items={languages.map((l) => ({ ...l, selected: l.key === 'ru', onSelect: () => setLast(l.label) }))}
          trigger={(props) => (
            <Button variant="ghost" icon="globe" {...props}>
              Рус
            </Button>
          )}
        />
      </Row>
      <Caption>Последний выбор: {last}</Caption>
    </GallerySection>
  )
}

function ToastButtons() {
  const { show } = useToast()
  return (
    <Row>
      <Button
        variant="soft"
        size="md"
        onClick={() => show({ message: 'Ссылка скопирована' })}
        data-testid="toast-neutral"
      >
        neutral
      </Button>
      <Button
        variant="soft"
        size="md"
        onClick={() => show({ message: 'Сохранено', tone: 'success' })}
        data-testid="toast-success"
      >
        success
      </Button>
      <Button
        variant="soft"
        size="md"
        onClick={() => show({ message: 'Не получилось сохранить. Попробуйте ещё раз.', tone: 'error' })}
        data-testid="toast-error"
      >
        error
      </Button>
      <Button
        variant="soft"
        size="md"
        onClick={() =>
          show({ message: 'Запись отменена', tone: 'success', action: { label: 'Вернуть', onClick: () => {} } })
        }
        data-testid="toast-action"
      >
        success + action
      </Button>
      <Button
        variant="soft"
        size="md"
        onClick={() =>
          show({
            message: 'Нет сети',
            tone: 'error',
            action: { label: 'Повторить', onClick: () => {} },
            duration: Infinity,
          })
        }
        data-testid="toast-error-action"
      >
        error + action, until dismissed
      </Button>
    </Row>
  )
}

function ToastDemo() {
  return (
    <GallerySection name="Toast" testId="toast">
      <Caption>
        Не больше двух, новый сверху; 4 с, 6 с с действием, ошибки 8 с. Наведение или фокус ставят таймер на паузу.
      </Caption>
      <ToastProvider>
        <ToastButtons />
        <Toaster placement="bottom" />
      </ToastProvider>
    </GallerySection>
  )
}

function NoticeDemo() {
  return (
    <GallerySection name="Notice" testId="notice">
      <div className="grid max-w-reading gap-3">
        <Notice tone="neutral" title="Почту и телефон не видят гости и поисковики.">
          Комиссии видят только проверенные данные, без контактов.
        </Notice>
        <Notice tone="info" title="Аккаунт ждёт подтверждения">
          Доступ откроется после подтверждения школой.
        </Notice>
        <Notice tone="success" title="Участие подтверждено">
          Грамота появится в профиле автоматически.
        </Notice>
        <Notice tone="warning" title="Нужна доработка">
          Добавь источники в конце работы и отправь снова.
        </Notice>
        <Notice
          tone="danger"
          live="alert"
          action={
            <Button variant="soft" size="sm">
              Повторить
            </Button>
          }
        >
          Не получилось загрузить.
        </Notice>
        <Notice tone="info" art="clipboard" title="Отзыв учителя">
          Хорошая структура. Добавь выводы в конце.
        </Notice>
      </div>
    </GallerySection>
  )
}

function PromoCardDemo() {
  const [hidden, setHidden] = useState(false)
  return (
    <GallerySection name="PromoCard" testId="promo-card">
      <div className="grid max-w-reading gap-3">
        <PromoCard
          art="phone"
          title="Поставь приложение на главный экран"
          body="Откроется как приложение."
          action={{ label: 'Как установить', onClick: () => {} }}
        />
        {!hidden && (
          <PromoCard
            art="envelope"
            title="Закончи профиль — 30 секунд"
            body="Комиссии увидят направления и навыки."
            action={{ label: 'Заполнить', href: '/me' }}
            onDismiss={() => setHidden(true)}
          />
        )}
      </div>
    </GallerySection>
  )
}

function SkeletonDemo() {
  const [run, setRun] = useState(0)
  return (
    <GallerySection name="Skeleton" testId="skeleton">
      <Row>
        <Button variant="soft" size="sm" onClick={() => setRun((n) => n + 1)}>
          Показать снова (через 300 мс)
        </Button>
      </Row>
      <div key={run} className="grid gap-6 md:grid-cols-3">
        <Skeleton variant="card" count={2} cardHeight={140} />
        <Skeleton variant="row" count={3} />
        <div className="flex flex-col gap-4 rounded-card bg-mist p-4.5">
          <Skeleton variant="line" count={3} tone="white" />
          <Skeleton variant="card" tone="white" cardHeight={96} />
        </div>
      </div>
    </GallerySection>
  )
}

function EmptyStateDemo() {
  return (
    <GallerySection name="EmptyState" testId="empty-state">
      <div className="grid gap-8 md:grid-cols-2">
        <div className="flex min-h-120 flex-col rounded-card border border-line px-page">
          <EmptyState
            art="megaphone"
            title="Пока нет акций."
            body="Учителя скоро добавят новые. Можно предложить свою."
            action={{ children: 'Предложить акцию', onClick: () => {} }}
            className="flex-1"
          />
        </div>
        <EmptyState
          size="section"
          art="search-speech"
          title="Ничего не нашли."
          body="Убери часть фильтров."
          action={{ children: 'Сбросить фильтры', onClick: () => {} }}
        />
      </div>
    </GallerySection>
  )
}

function StatusScreenDemo() {
  const common = useTranslations('common')
  const retry = { children: common('retry'), onClick: () => {} }
  const home = { children: common('home'), href: '/' }
  const frame = 'flex min-h-120 flex-col rounded-card border border-line'
  return (
    <GallerySection name="StatusScreen" testId="status-screen">
      <Caption>Заголовки здесь h3, чтобы галерея не получила пять h1; на странице StatusScreen рендерит h1.</Caption>
      <div className="grid gap-6 md:grid-cols-2 xl:grid-cols-3">
        <div className={frame}>
          <StatusScreen kind="offline" action={retry} headingLevel="h3" />
        </div>
        <div className={frame}>
          <StatusScreen kind="error" action={retry} headingLevel="h3" />
        </div>
        <div className={frame}>
          <StatusScreen kind="notFound" action={home} headingLevel="h3" />
        </div>
        <div className={frame}>
          <StatusScreen
            kind="noAccess"
            reason="Доступ откроется после подтверждения школой."
            action={home}
            headingLevel="h3"
          />
        </div>
        <div className={frame}>
          <StatusScreen
            kind="pending"
            title="Аккаунт ждёт подтверждения."
            body="Завуч проверит, что вы работаете в школе. Обычно это занимает день."
            headingLevel="h3"
          />
        </div>
      </div>
    </GallerySection>
  )
}

function ErrorSummaryDemo() {
  return (
    <GallerySection name="ErrorSummary" testId="error-summary">
      <div className="max-w-reading">
        <ErrorSummary
          errors={[
            { fieldId: 'demo-title', message: 'Введите название акции' },
            { fieldId: 'demo-date', message: 'Выберите дату в будущем' },
          ]}
        />
      </div>
    </GallerySection>
  )
}

/** Overlays and feedback (docs/02 §5.1.5, §5.4, §5.5.17). */
export function OverlaysSection() {
  return (
    <div className="flex flex-col gap-12">
      <HeroBlockDemo />
      <SheetDemo />
      <DialogDemo />
      <ConfirmSheetDemo />
      <MenuDemo />
      <ToastDemo />
      <NoticeDemo />
      <PromoCardDemo />
      <SkeletonDemo />
      <EmptyStateDemo />
      <StatusScreenDemo />
      <ErrorSummaryDemo />
    </div>
  )
}
