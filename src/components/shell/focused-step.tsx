'use client'
import { useEffect, useRef, type ReactNode } from 'react'
import { HeroBlock } from '@/components/ui/hero-block'
import type { ArtName } from '@/config/art'
import { useFocusInvalid } from '@/lib/use-focus-invalid'
import { ActionBar } from './action-bar'
import { AppHeader } from './app-header'
import { SplitLayout } from './split-layout'

type FocusedStepProps = {
  /** Changes with every step: focus then moves to the new heading. */
  step: string | number
  art: ArtName
  /** Names the header of the flow for assistive technology. */
  flow: string
  back?: string | boolean | (() => void)
  /** The ✕ in place of the back button, for a flow that keeps what was answered (docs/02 §7.10) */
  close?: string | (() => void)
  progress?: { total: number; current: number }
  title: ReactNode
  body?: ReactNode
  children?: ReactNode
  /** With `primary type="submit"`, Enter in a field does the same as the button. */
  onSubmit?: (answers: FormData) => void
  /** How the form is sent before the page has hydrated. A GET puts the answers into the URL: only if they belong there. */
  method?: 'post' | 'get'
  primary?: ReactNode
  secondary?: ReactNode
  /** A small line above the buttons */
  note?: ReactNode
  /** More room for the words on a desktop */
  wide?: boolean
  'data-testid'?: string
}

/** One question of a focused flow (docs/02 §7.2, §7.3), inside `FocusedShell`: compact hero, words, one action. */
export function FocusedStep({
  step,
  art,
  flow,
  back,
  close,
  progress,
  title,
  body,
  children,
  onSubmit,
  method = 'post',
  primary,
  secondary,
  note,
  wide,
  ...rest
}: FocusedStepProps) {
  const heading = useRef<HTMLHeadingElement>(null)
  const shown = useRef(step)
  const form = useRef<HTMLFormElement & HTMLDivElement>(null)
  const { arm, disarm } = useFocusInvalid(form)
  useEffect(() => {
    if (shown.current === step) return
    shown.current = step
    disarm()
    window.scrollTo(0, 0)
    heading.current?.focus({ preventScroll: true })
  }, [step, disarm])

  const header = { variant: 'focused', title: flow, back, close, progress } as const
  const Body = onSubmit ? 'form' : 'div'
  return (
    <SplitLayout
      art={art}
      panel="fixed"
      wide={wide}
      hero={
        <div className="md:px-page md:pt-6">
          <HeroBlock
            art={art}
            size="compact"
            className="md:mx-auto md:max-w-column"
            header={<AppHeader {...header} tone="violet" />}
          />
        </div>
      }
    >
      <div className="-mx-3 mb-6 hidden lg:block">
        <AppHeader {...header} />
      </div>
      <Body
        ref={form}
        {...(onSubmit && {
          method,
          noValidate: true,
          onSubmit: (e: React.FormEvent) => {
            e.preventDefault()
            arm()
            onSubmit(new FormData(form.current!))
          },
          onInput: disarm,
        })}
        className="flex flex-col gap-6 max-md:min-h-[calc(100dvh-var(--spacing-hero-compact)-var(--safe-top)-4rem)]"
        {...rest}
      >
        <div className="@container flex flex-col gap-3">
          {/* 16rem: text at 200 %. Where there is room, hyphens would break words that need none. */}
          <h1
            ref={heading}
            tabIndex={-1}
            className="text-title wrap-break-word focus:outline-hidden @max-[16rem]:hyphens-auto"
          >
            {title}
          </h1>
          {body && <div className="text-body text-muted">{body}</div>}
        </div>
        {children}
        {primary && (
          <ActionBar
            primary={primary}
            secondary={secondary}
            note={note}
            className="-mx-page mt-auto -mb-[calc(3.5rem+1px)] md:mx-0 md:mb-0"
          />
        )}
      </Body>
    </SplitLayout>
  )
}
