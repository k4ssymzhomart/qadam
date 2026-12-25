'use client'
import { useTranslations } from 'next-intl'
import { IconButton } from '@/components/ui/icon-button'
import { useToast } from '@/components/ui/toast'

/** A code that is shown once: large, spelled out for screen readers by its own letters, with a copy button. */
export function CopyCode({ code, ...rest }: { code: string; 'data-testid': string }) {
  const t = useTranslations('ui')
  const tErrors = useTranslations('errors')
  const toast = useToast()
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(code)
      toast.show({ message: t('codeCopied'), tone: 'success' })
    } catch {
      toast.show({ message: tErrors('generic'), tone: 'error' }) // no permission: the code stays readable
    }
  }
  return (
    <div className="flex items-center gap-2">
      <p className="min-w-0 text-heading tracking-code break-all select-all" {...rest}>
        {code}
      </p>
      <IconButton glyph="copy" label={t('copyCode')} onClick={() => void copy()} />
    </div>
  )
}
