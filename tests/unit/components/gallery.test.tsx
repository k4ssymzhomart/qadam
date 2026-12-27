// @vitest-environment node
import type { ComponentType } from 'react'
import { renderToString } from 'react-dom/server'
import { expect, it, vi } from 'vitest'
import { inIntl } from '../render'

vi.mock('next/navigation', () => ({
  usePathname: () => '/dev/ui',
  useRouter: () => ({ refresh: () => {}, back: () => {}, push: () => {}, replace: () => {} }),
  useSearchParams: () => new URLSearchParams(),
}))

const { CabinetsSection } = await import('@/app/dev/ui/_sections/cabinets')
const { DisplaySection } = await import('@/app/dev/ui/_sections/display')
const { FilesSection } = await import('@/app/dev/ui/_sections/files')
const { FoundationSection } = await import('@/app/dev/ui/_sections/foundation')
const { InputsSection } = await import('@/app/dev/ui/_sections/inputs')
const { LaunchSection } = await import('@/app/dev/ui/_sections/launch')
const { OverlaysSection } = await import('@/app/dev/ui/_sections/overlays')
const { ShellSection } = await import('@/app/dev/ui/_sections/shell')
const { VolunteerSection } = await import('@/app/dev/ui/_sections/volunteer')
const { WorksSection } = await import('@/app/dev/ui/_sections/works')

// One section that cannot is enough for a 500 on the whole page
it.each<[string, ComponentType]>([
  ['foundation', FoundationSection],
  ['shell', ShellSection],
  ['inputs', InputsSection],
  ['overlays', OverlaysSection],
  ['display', DisplaySection],
  ['volunteer', VolunteerSection],
  ['works', WorksSection],
  ['files', FilesSection],
  ['cabinets', CabinetsSection],
  ['launch', LaunchSection],
])('/dev/ui, %s: can be drawn by the server, which has no document', (_, Section) => {
  expect(renderToString(inIntl(<Section />))).toContain('data-testid="gallery-')
})
