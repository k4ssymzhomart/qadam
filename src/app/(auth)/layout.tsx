import { FocusedShell } from '@/components/shell/focused-shell'

export default function AuthLayout({ children }: LayoutProps<'/'>) {
  return (
    <FocusedShell header={null} inlineAction>
      {children}
    </FocusedShell>
  )
}
