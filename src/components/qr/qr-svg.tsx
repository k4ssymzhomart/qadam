import { cn } from '@/lib/cn'

type QrSvgProps = { svg: string | undefined; alt: string; className?: string; 'data-testid'?: string }

/**
 * A QR from `renderQrSvg`, the only raw HTML of the app: our own server drew it, and no person's text is in it. Anything else
 * is not rendered. A browser that darkens pages by force leaves it alone: not every camera reads an inverted code.
 */
export function QrSvg({ svg, alt, className, ...rest }: QrSvgProps) {
  if (!svg?.startsWith('<svg')) return null
  return (
    <div
      role="img"
      aria-label={alt}
      className={cn('scheme-only-light forced-color-adjust-none', className)}
      dangerouslySetInnerHTML={{ __html: svg }}
      {...rest}
    />
  )
}
