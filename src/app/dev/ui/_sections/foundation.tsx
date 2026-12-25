'use client'
import { useState } from 'react'
import { Art } from '@/components/ui/art'
import { Button } from '@/components/ui/button'
import { Glyph, GLYPH_NAMES } from '@/components/ui/glyph'
import { GoogleButton } from '@/components/ui/google-button'
import { IconButton } from '@/components/ui/icon-button'
import { Logo, Mark } from '@/components/ui/logo'
import { RepsPattern } from '@/components/ui/reps-pattern'
import { SkipLink } from '@/components/ui/skip-link'
import { Spinner } from '@/components/ui/spinner'
import { TextLink } from '@/components/ui/text-link'
import { VisuallyHidden } from '@/components/ui/visually-hidden'
import { GallerySection, OnViolet, Row } from './gallery-section'

export function FoundationSection() {
  const [loading, setLoading] = useState(false)
  return (
    <>
      <GallerySection id="logo" title="Logo">
        <Row label="lockup · dark · sm / md / lg">
          <Logo size="sm" />
          <Logo size="md" />
          <Logo size="lg" />
          <Logo size="md" href="/" />
          <Logo size="md" tone="ink" />
        </Row>
        <OnViolet>
          <Row label="light">
            <Logo size="sm" tone="light" />
            <Logo size="md" tone="light" />
            <Logo size="lg" tone="light" />
          </Row>
        </OnViolet>
      </GallerySection>

      <GallerySection id="mark" title="Mark">
        <Row>
          <Mark height={14} />
          <Mark height={24} />
          <Mark height={40} tone="ink" />
        </Row>
        <OnViolet>
          <Mark height={40} tone="light" />
        </OnViolet>
      </GallerySection>

      <GallerySection id="art" title="Art">
        <Row label="24 · 28 · 40 · 64 · 96 · 124">
          {([24, 28, 40, 64, 96, 124] as const).map((s) => (
            <Art key={s} name="rocket" size={s} />
          ))}
        </Row>
        <Row label="off: -off file · art-off filter">
          <Art name="tab-home" size={28} off />
          <Art name="sneaker" size={28} off />
        </Row>
        <OnViolet>
          <Art name="stairs" size={124} />
        </OnViolet>
      </GallerySection>

      <GallerySection id="glyph" title="Glyph">
        <ul className="grid grid-cols-4 gap-3 md:grid-cols-8">
          {GLYPH_NAMES.map((name) => (
            <li key={name} className="flex flex-col items-center gap-1 rounded-field bg-mist p-2">
              <Glyph name={name} />
              <span className="text-small text-muted">{name}</span>
            </li>
          ))}
        </ul>
      </GallerySection>

      <GallerySection id="reps-pattern" title="RepsPattern">
        <div className="grid gap-3 md:grid-cols-3">
          {(['sm', 'md', 'lg'] as const).map((scale) => (
            <div
              key={scale}
              data-surface="violet"
              className="relative isolate h-40 overflow-hidden rounded-card bg-violet p-4 text-white"
            >
              <RepsPattern scale={scale} quiet={scale === 'md' ? 'bottom' : 'none'} />
              <span className="text-heading">reps-{scale}</span>
            </div>
          ))}
        </div>
      </GallerySection>

      <GallerySection id="visually-hidden" title="VisuallyHidden">
        <p className="text-body">
          Текст для экранных дикторов: <VisuallyHidden>скрытая подпись</VisuallyHidden>(невидим на экране).
        </p>
      </GallerySection>

      <GallerySection id="skip-link" title="SkipLink">
        <p className="text-small text-muted">Нажмите Tab в начале страницы: появится чёрная таблетка.</p>
        <SkipLink />
      </GallerySection>

      <GallerySection id="button" title="Button">
        {(['lg', 'md', 'sm'] as const).map((size) => (
          <Row key={size} label={size}>
            <Button size={size}>Записаться</Button>
            <Button size={size} variant="soft">
              Отмена
            </Button>
            <Button size={size} variant="white">
              Белая
            </Button>
            <Button size={size} variant="ghost">
              Пропустить
            </Button>
          </Row>
        ))}
        <Row label="loading · disabled · icons · block">
          <Button loading={loading} onClick={() => setLoading(true)}>
            Отправить
          </Button>
          <Button variant="soft" onClick={() => setLoading(false)}>
            Сбросить
          </Button>
          <Button disabled>Недоступно</Button>
          <Button variant="soft" icon="download">
            Скачать PDF
          </Button>
          <Button variant="soft" iconRight="chevron-right">
            Дальше
          </Button>
        </Row>
        <Button block>Кнопка во всю ширину с длинной подписью, которая переносится на вторую строку</Button>
        <OnViolet>
          <Row>
            <Button variant="white">Открыть ленту</Button>
            <Button variant="ghost" tone="onViolet">
              Связать Telegram
            </Button>
          </Row>
        </OnViolet>
      </GallerySection>

      <GallerySection id="icon-button" title="IconButton">
        <Row>
          {(['plain', 'soft', 'ink', 'white', 'lilac'] as const).map((variant) => (
            <IconButton key={variant} glyph="share" label={`Поделиться (${variant})`} variant={variant} />
          ))}
          <IconButton glyph="bell" label="Уведомления, есть новые" badge />
          <IconButton glyph="star-filled" label="В шортлисте" pressed variant="soft" />
          <IconButton glyph="close" label="Закрыть" size="sm" variant="soft" />
          <IconButton glyph="more" label="Ещё" disabled />
        </Row>
        <OnViolet>
          <Row>
            <IconButton glyph="back" label="Назад" variant="onViolet" />
            <IconButton glyph="bell" label="Уведомления" variant="onViolet" badge />
          </Row>
        </OnViolet>
      </GallerySection>

      <GallerySection id="text-link" title="TextLink">
        <Row>
          <TextLink href="/dev/ui">Все</TextLink>
          <TextLink href="https://example.com" external>
            Внешняя ссылка
          </TextLink>
        </Row>
        <div className="rounded-option bg-lilac p-4">
          <TextLink href="/dev/ui" tone="violet-press">
            На сиреневом
          </TextLink>
        </div>
        <OnViolet>
          <TextLink href="/dev/ui" tone="white">
            На фиолетовом
          </TextLink>
        </OnViolet>
      </GallerySection>

      <GallerySection id="google-button" title="GoogleButton">
        <div className="flex max-w-column flex-col gap-3">
          <GoogleButton label="Продолжить с Google" />
          <GoogleButton label="Продолжить с Google" loading />
        </div>
      </GallerySection>

      <GallerySection id="spinner" title="Spinner">
        <Row>
          <Spinner size={56} />
          <Spinner size={20} />
          <span className="rounded-full bg-ink p-2">
            <Spinner size={20} tone="onColor" decorative />
          </span>
        </Row>
      </GallerySection>
    </>
  )
}
