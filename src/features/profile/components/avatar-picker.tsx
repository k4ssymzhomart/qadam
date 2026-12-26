'use client'
import { useTranslations } from 'next-intl'
import { useOptimistic, useState } from 'react'
import { Avatar, initials } from '@/components/ui/avatar'
import { Button } from '@/components/ui/button'
import { Glyph } from '@/components/ui/glyph'
import { Sheet } from '@/components/ui/sheet'
import { isArtName } from '@/config/art'
import { avatarPresets, type AvatarPreset } from '@/config/avatars'
import { useAct } from '@/lib/use-act'
import { updateAvatarPreset } from '../actions'

/** The hero avatar; a tap offers the 12 pictures or the initials and saves at once. No photos (R29) [N9]. */
export function AvatarPicker({ name, preset }: { name: string; preset: string | null }) {
  const t = useTranslations('profile')
  const tUi = useTranslations('ui')
  const [open, setOpen] = useState(false)
  const [pending, act] = useAct()
  const current = isArtName(preset) ? preset : undefined
  const [shown, setShown] = useOptimistic<string | null>(current ?? null)

  const choose = (next: AvatarPreset | null) =>
    act(
      () => {
        setShown(next) // the ring answers the tap at once; it goes back when saving fails
        return updateAvatarPreset({ preset: next })
      },
      { done: tUi('saved'), onOk: () => setOpen(false) },
    )
  // Letters that stand on a button are part of its name, for people who control the page by voice (WCAG 2.5.3)
  const withLetters = (label: string) => [initials(name), label].filter(Boolean).join(', ')
  // Buttons, not radios: an arrow key on a radio would already save the neighbour and close the sheet
  const option = (value: AvatarPreset | null) => (
    <button
      type="button"
      key={value ?? 'initials'}
      aria-label={value ? t(`presets.${value}`) : withLetters(t('initials'))}
      aria-pressed={shown === value}
      onClick={() => !pending && void choose(value)}
      className="flex items-center justify-center rounded-card p-2 aria-pressed:bg-lilac aria-pressed:inset-ring-2 aria-pressed:inset-ring-violet"
      data-testid={`avatar-preset-${value ?? 'initials'}`}
    >
      <Avatar name={name} preset={value ?? undefined} size={56} decorative />
    </button>
  )

  return (
    <>
      <button
        type="button"
        aria-label={current ? t('changeAvatar') : withLetters(t('changeAvatar'))}
        onClick={() => setOpen(true)}
        className="relative shrink-0 rounded-full"
        data-testid="me-avatar"
      >
        <Avatar name={name} preset={current} size={96} decorative className="ring-2 ring-white lg:hidden" />
        <Avatar
          name={name}
          preset={current}
          size={160}
          decorative
          className="hidden ring-2 ring-white lg:inline-flex"
        />
        <span className="absolute right-0 bottom-0 flex size-8 items-center justify-center rounded-full bg-white text-ink lg:right-2 lg:bottom-2">
          <Glyph name="pencil" size={16} />
        </span>
      </button>
      <Sheet
        open={open}
        onClose={() => setOpen(false)}
        title={t('avatar')}
        footer={
          <Button variant="ghost" block onClick={() => setOpen(false)}>
            {tUi('cancel')}
          </Button>
        }
        data-testid="avatar-sheet"
      >
        <fieldset aria-busy={pending || undefined}>
          <legend className="sr-only">{t('avatar')}</legend>
          <div className="grid grid-cols-[repeat(auto-fill,minmax(4.5rem,1fr))] gap-2">
            {[null, ...avatarPresets].map(option)}
          </div>
        </fieldset>
      </Sheet>
    </>
  )
}
