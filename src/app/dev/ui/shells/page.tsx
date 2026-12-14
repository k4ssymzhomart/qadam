import { getTranslations } from 'next-intl/server'
import { ActionBar } from '@/components/shell/action-bar'
import { AppHeader } from '@/components/shell/app-header'
import { AppShell } from '@/components/shell/app-shell'
import { FocusedShell } from '@/components/shell/focused-shell'
import { Button } from '@/components/ui/button'
import { activeNavKey, NAV, type NavRole } from '@/config/nav'

// /dev/ui/shells?role=&path=&variant=root|pushed|focused — the role shells with sample content (P1 §6.3).
const ROLES: NavRole[] = ['student', 'teacher', 'school_admin', 'committee', 'admin']
const PROFILES: Record<NavRole, { name: string; preset?: 'rocket' | 'sun' | 'compass' }> = {
  student: { name: 'Аружан Сейткали', preset: 'rocket' },
  teacher: { name: 'Гульнара Серикова' },
  school_admin: { name: 'Айдос Маратов', preset: 'sun' },
  committee: { name: 'Динара Абенова', preset: 'compass' },
  admin: { name: 'Qadam Admin' },
}

function Sample() {
  return (
    <div className="flex flex-col gap-3 px-page py-6 lg:px-page-lg">
      {Array.from({ length: 6 }, (_, i) => (
        <div key={i} className="rounded-card bg-mist p-5">
          <p className="text-body-strong">Карточка {i + 1}</p>
          <p className="text-small text-muted">Пример содержимого для проверки оболочки.</p>
        </div>
      ))}
    </div>
  )
}

export default async function ShellsPage({ searchParams }: PageProps<'/dev/ui/shells'>) {
  const sp = await searchParams
  const role = ROLES.find((r) => r === sp.role) ?? 'student'
  const path = typeof sp.path === 'string' && sp.path.startsWith('/') ? sp.path : NAV[role].tabs[0].href
  const variant = sp.variant === 'pushed' || sp.variant === 'focused' ? sp.variant : 'root'
  const t = await getTranslations('nav')
  const activeKey = activeNavKey(role, path, 'tabbar')
  const activeItem = [...NAV[role].tabs, ...NAV[role].railExtras].find((i) => i.key === activeKey)
  const title = activeItem ? t(activeItem.label) : 'Экран'

  if (variant === 'focused') {
    return (
      <FocusedShell
        header={<AppHeader variant="focused" title={title} back="/dev/ui" progress={{ total: 6, current: 2 }} />}
        actionBar={<ActionBar primary={<Button block>Далее</Button>} />}
      >
        <div className="mx-auto flex max-w-column flex-col gap-4 px-page py-8">
          <h1 className="text-title">Как тебя зовут?</h1>
          <p className="text-body text-muted">Фокусный поток: без таб-бара и без рейла.</p>
        </div>
      </FocusedShell>
    )
  }

  return (
    <AppShell role={role} profile={PROFILES[role]} pathname={path} badges={role === 'student' ? ['projects'] : []}>
      {variant === 'pushed' ? (
        <AppHeader variant="pushed" title="Субботник в Ботаническом саду" back="/dev/ui" />
      ) : (
        <AppHeader variant="root" title={title} bellBadge />
      )}
      <Sample />
    </AppShell>
  )
}
