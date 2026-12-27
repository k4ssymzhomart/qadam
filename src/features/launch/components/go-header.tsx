import { LanguageSwitcher } from '@/components/shell/language-switcher'
import { Logo } from '@/components/ui/logo'
import { cn } from '@/lib/cn'

/** The top of `/go` on violet (docs/02 §7.24): the logo and the languages, nothing that leads away. */
export const GoHeader = ({ className }: { className?: string }) => (
  <div className={cn('flex min-h-header items-center justify-between gap-2 px-page pt-(--safe-top)', className)}>
    <Logo tone="light" size="sm" />
    <LanguageSwitcher variant="inline" tone="onViolet" className="justify-end" />
  </div>
)
