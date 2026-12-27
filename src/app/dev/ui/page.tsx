import { CabinetsSection } from './_sections/cabinets'
import { DisplaySection } from './_sections/display'
import { FilesSection } from './_sections/files'
import { FoundationSection } from './_sections/foundation'
import { InputsSection } from './_sections/inputs'
import { LaunchSection } from './_sections/launch'
import { OverlaysSection } from './_sections/overlays'
import { ShellSection } from './_sections/shell'
import { VolunteerSection } from './_sections/volunteer'
import { WorksSection } from './_sections/works'

// /dev/ui: every component of docs/02 §5.0.1 in its states (P1-S3). 404 in production (layout).
export default function GalleryPage() {
  return (
    <main id="main" className="mx-auto w-full max-w-app px-page pb-24 lg:px-page-lg">
      <h1 className="pt-8 text-title lg:text-title-xl">UI-кит</h1>
      <p className="pt-2 text-body text-muted">
        Состояния: по умолчанию, фокус (Tab), недоступно, загрузка, ошибка; на белом и на фиолетовом.
      </p>
      <FoundationSection />
      <ShellSection />
      <InputsSection />
      <OverlaysSection />
      <DisplaySection />
      <VolunteerSection />
      <WorksSection />
      <FilesSection />
      <CabinetsSection />
      <LaunchSection />
    </main>
  )
}
