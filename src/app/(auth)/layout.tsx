import { FocusedShell } from '@/components/shell/focused-shell'
import { authTexts } from '@/i18n/client-namespaces'
import { MoreTexts } from '@/i18n/more-texts'

export default function AuthLayout({ children }: LayoutProps<'/'>) {
  return (
    <MoreTexts names={authTexts}>
      <FocusedShell header={null} inlineAction>
        {children}
      </FocusedShell>
    </MoreTexts>
  )
}
