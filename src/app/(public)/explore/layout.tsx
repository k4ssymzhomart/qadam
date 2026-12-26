import { PublicShell } from '@/components/shell/public-shell'

/** One shell for the showcase and for what opens from it, also when that is not available. */
export default function ExploreLayout({ children }: LayoutProps<'/explore'>) {
  return (
    <PublicShell>
      {/* The bar of 1200 px is higher than the scroll-padding of the page: what gets the focus stays clear of it */}
      <div className="lg:[&_:is(a,button)]:scroll-mt-6">{children}</div>
    </PublicShell>
  )
}
