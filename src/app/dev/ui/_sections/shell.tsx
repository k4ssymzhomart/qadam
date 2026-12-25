'use client'
import Link from 'next/link'
import { useState } from 'react'
import { InstallPrompt } from '@/components/pwa/install-prompt'
import { OfflineBanner } from '@/components/pwa/offline-banner'
import { ActionBar } from '@/components/shell/action-bar'
import { AppHeader } from '@/components/shell/app-header'
import { BentoCard, BentoGrid } from '@/components/shell/bento-grid'
import { DetailLayout } from '@/components/shell/detail-layout'
import { LanguageSwitcher } from '@/components/shell/language-switcher'
import { MasterDetail } from '@/components/shell/master-detail'
import { MomentLayout } from '@/components/shell/moment-layout'
import { PublicTopBar } from '@/components/shell/public-top-bar'
import { Rail } from '@/components/shell/rail'
import { SplitLayout } from '@/components/shell/split-layout'
import { TabBar } from '@/components/shell/tab-bar'
import { Button } from '@/components/ui/button'
import { SelectField } from '@/components/ui/select-field'
import { GallerySection, OnViolet, Row } from './gallery-section'

const SCHOOLS = [
  'BINOM School',
  'Школа-лицей № 1',
  'НИШ ФМН',
  'Гимназия № 4',
  'Лицей № 15',
  'Школа № 80',
  'Школа № 64',
  'Школа № 90',
  'Школа № 12',
].map((label, i) => ({ value: String(i), label }))

// Fixed bars render inside a transformed frame, so their `fixed` position is relative to the frame.
function Frame({ height, children }: { height: string; children: React.ReactNode }) {
  return (
    <div className={`relative overflow-hidden rounded-card border border-line [transform:translateZ(0)] ${height}`}>
      {children}
    </div>
  )
}

export function ShellSection() {
  const [grade, setGrade] = useState<string>()
  const [school, setSchool] = useState<string>()
  return (
    <>
      <GallerySection id="app-header" title="AppHeader">
        <Frame height="h-48">
          <AppHeader variant="root" title="Главная" bellBadge showSearch />
        </Frame>
        <Frame height="h-48">
          <AppHeader variant="pushed" title="Субботник в Ботаническом саду" back="/dev/ui" />
        </Frame>
        <Frame height="h-20">
          <AppHeader variant="focused" title="Онбординг" back="/dev/ui" progress={{ total: 6, current: 2 }} />
        </Frame>
        <OnViolet className="p-0">
          <AppHeader
            variant="focused"
            tone="violet"
            title="Онбординг"
            close="/dev/ui"
            progress={{ total: 6, current: 4 }}
          />
        </OnViolet>
      </GallerySection>

      <GallerySection id="action-bar" title="ActionBar">
        <ActionBar
          primary={<Button block>Отправить на проверку</Button>}
          secondary={<Button variant="ghost">Сохранить черновик</Button>}
        />
        <ActionBar
          layout="split"
          note="Ученик получит грамоту автоматически."
          primary={<Button block>Проверено</Button>}
          secondary={
            <Button block variant="soft">
              На доработку
            </Button>
          }
        />
      </GallerySection>

      <GallerySection id="tab-bar" title="TabBar">
        <p className="text-small text-muted">Ниже 768 px. Полная проверка ролей: /dev/ui/shells.</p>
        <Frame height="h-24 md:hidden">
          <TabBar role="student" pathname="/projects" badges={['volunteer']} />
        </Frame>
      </GallerySection>

      <GallerySection id="rail" title="Rail">
        <p className="text-small text-muted">С 768 px.</p>
        <Frame height="h-[44rem] max-md:hidden">
          <Rail role="admin" pathname="/admin/partners" profile={{ name: 'Qadam Admin' }} bellBadge />
        </Frame>
      </GallerySection>

      <GallerySection id="public-top-bar" title="PublicTopBar">
        <Frame height="h-24">
          <PublicTopBar
            cta="signIn"
            links={[
              { href: '/explore', label: 'Витрина' },
              { href: '/verify', label: 'Проверить грамоту' },
            ]}
          />
        </Frame>
        <OnViolet className="p-0">
          <PublicTopBar tone="overViolet" cta="cabinet" />
        </OnViolet>
      </GallerySection>

      <GallerySection id="language-switcher" title="LanguageSwitcher">
        <Row label="compact · inline">
          <LanguageSwitcher variant="compact" />
          <LanguageSwitcher variant="inline" />
        </Row>
        <OnViolet>
          <Row>
            <LanguageSwitcher variant="compact" tone="onViolet" />
            <LanguageSwitcher variant="inline" tone="onViolet" />
          </Row>
        </OnViolet>
      </GallerySection>

      <GallerySection id="select-field" title="SelectField">
        <div className="grid max-w-reading gap-4">
          <SelectField
            label="Класс"
            placeholder="Выберите класс"
            value={grade}
            onChange={setGrade}
            options={['5', '6', '7', '8', '9', '10', '11'].map((g) => ({ value: g, label: `${g} класс` }))}
          />
          <SelectField
            label="Школа"
            placeholder="Найдите школу"
            value={school}
            onChange={setSchool}
            options={SCHOOLS}
            hint="Больше 8 вариантов: сверху поиск."
          />
          <SelectField
            label="Предмет"
            placeholder="Выберите"
            onChange={() => {}}
            options={[{ value: 'x', label: 'Физика' }]}
            error="Выберите предмет."
          />
          <SelectField label="Недоступно" placeholder="—" onChange={() => {}} options={[]} disabled />
        </div>
      </GallerySection>

      <GallerySection id="install-prompt" title="InstallPrompt">
        <p className="text-small text-muted">
          Настоящий баннер показывается только на подходящем устройстве; ниже превью обоих состояний.
        </p>
        <div className="grid max-w-reading gap-3">
          <InstallPrompt />
          <InstallPrompt preview="chromium" />
          <InstallPrompt preview="ios" />
        </div>
      </GallerySection>

      <GallerySection id="offline-banner" title="OfflineBanner">
        <p className="text-small text-muted">Появляется при событии offline; ниже превью.</p>
        <Frame height="h-12">
          <OfflineBanner preview />
        </Frame>
      </GallerySection>

      <GallerySection id="app-shell" title="AppShell · FocusedShell · PublicShell">
        <Row>
          <Link
            className="inline-flex min-h-11 items-center text-label font-semibold text-violet"
            href="/dev/ui/shells?role=teacher&path=/teacher/reviews"
          >
            AppShell (учитель)
          </Link>
          <Link
            className="inline-flex min-h-11 items-center text-label font-semibold text-violet"
            href="/dev/ui/shells?role=student&path=/home&variant=focused"
          >
            FocusedShell
          </Link>
          <Link className="inline-flex min-h-11 items-center text-label font-semibold text-violet" href="/privacy">
            PublicShell (/privacy)
          </Link>
        </Row>
      </GallerySection>

      <GallerySection id="split-layout" title="SplitLayout">
        <Frame height="h-[40rem]">
          <SplitLayout art="stairs" supports={['gradcap', 'medal-check']} panel="half">
            <h3 className="text-title lg:text-title-xl">Каждый шаг — в портфолио.</h3>
            <p className="text-body text-muted">Колонка 480 справа от фиолетовой панели (с 1200 px).</p>
          </SplitLayout>
        </Frame>
      </GallerySection>

      <GallerySection id="bento-grid" title="BentoGrid">
        <BentoGrid>
          <BentoCard span={8} hero title="Ждут проверки">
            <p className="text-title">7 работ</p>
            <Button variant="white" size="md" className="self-start">
              Открыть очередь
            </Button>
          </BentoCard>
          <BentoCard span={4} title="Сегодня">
            <p className="text-body">Субботник · 10:00</p>
          </BentoCard>
          <BentoCard span={6} title="Новые работы">
            <p className="text-body text-muted">Качество воды · Аружан С.</p>
          </BentoCard>
          <BentoCard span={6} title="Статистика">
            <p className="text-body text-muted">214 участников · 37 работ</p>
          </BentoCard>
        </BentoGrid>
      </GallerySection>

      <GallerySection id="detail-layout" title="DetailLayout">
        <DetailLayout
          art="megaphone"
          heroContent={<p className="text-title-xl">Субботник</p>}
          aside={<Button block>Записаться</Button>}
        >
          <p className="text-body">Основная колонка 720: описание, файлы, история.</p>
        </DetailLayout>
      </GallerySection>

      <GallerySection id="master-detail" title="MasterDetail">
        <MasterDetail
          filters={<p className="text-label">Фильтры</p>}
          preview={<p className="text-label">Превью 420</p>}
        >
          <p className="rounded-card bg-mist p-6 text-body">Результаты (DataTable, P2/P5)</p>
        </MasterDetail>
      </GallerySection>

      <GallerySection id="moment-layout" title="MomentLayout">
        <Frame height="h-[36rem]">
          <MomentLayout
            art="party"
            title="Готово, Аружан."
            body="BINOM · 9 класс · 3 интереса"
            primary={
              <Button variant="white" block>
                Открыть ленту
              </Button>
            }
            secondary={
              <Button variant="ghost" tone="onViolet">
                Связать Telegram
              </Button>
            }
          />
        </Frame>
      </GallerySection>
    </>
  )
}
