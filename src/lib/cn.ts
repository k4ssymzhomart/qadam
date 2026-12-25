import { clsx, type ClassValue } from 'clsx'
import { extendTailwindMerge } from 'tailwind-merge'

// tailwind-merge must know the Qadam tokens (docs/02 §2.13): otherwise `text-body` (a size) would be read as a
// colour and drop `text-white`, and `rounded-card` / `shadow-sheet` would not override each other.
const twMerge = extendTailwindMerge({
  extend: {
    theme: {
      color: [
        'ink',
        'white',
        'violet',
        'violet-tint',
        'violet-press',
        'mist',
        'line',
        'lilac',
        'lilac-2',
        'gray',
        'faint',
        'muted',
        'ink-hover',
        'scrim',
        'success',
        'success-press',
        'success-soft',
        'success-ink',
        'danger',
        'danger-press',
        'danger-soft',
        'danger-ink',
        'warning',
        'warning-press',
        'warning-soft',
        'warning-ink',
        'info',
        'info-soft',
        'info-ink',
      ],
      text: [
        'display-xl',
        'title-xl',
        'title-l',
        'title',
        'heading',
        'lead',
        'body-strong',
        'body',
        'label',
        'small-strong',
        'small',
        'tab',
      ],
      radius: ['pill', 'sheet', 'card', 'option', 'field', 'tile', 'badge', 'check'],
      shadow: ['sheet', 'dialog', 'popover', 'toast', 'knob'],
      spacing: ['page', 'page-sm', 'page-lg', 'header', 'tabbar', 'rail', 'hero', 'hero-compact', 'panel', 'actionbar'],
      tracking: ['code'],
      ease: ['standard', 'exit', 'spring'],
      animate: ['sheet-up', 'fade-in', 'pop', 'float', 'pulse-soft', 'spin', 'indeterminate'],
      container: ['column', 'reading', 'detail', 'landing', 'app'],
      breakpoint: ['md', 'lg', 'xl'],
    },
  },
})

export function cn(...inputs: ClassValue[]): string {
  return twMerge(clsx(inputs))
}
