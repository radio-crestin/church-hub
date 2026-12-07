import { usePage } from './PageContext'
import {
  FORMATS,
  SCREENSHOTS,
  type ScreenshotName,
  screenshotPath,
} from '../screenshots'

interface ScreenshotProps {
  name: ScreenshotName
  alt: string
  /** The `sizes` attribute: how wide it shows at each breakpoint. */
  sizes: string
  className?: string
  /** In the first viewport: fetched at once, first. */
  eager?: boolean
}

/**
 * A real screenshot of the app in the visitor's theme and the page's
 * language: AVIF, else WebP, at the width the layout needs. Lazy, with its
 * size set, so nothing moves when it arrives (eager in the first viewport).
 */
export function Screenshot({
  name,
  alt,
  sizes,
  className = '',
  eager = false,
}: ScreenshotProps) {
  const { locale, asset } = usePage()
  const spec = SCREENSHOTS[name]
  const srcSet = (theme: 'light' | 'dark', format: (typeof FORMATS)[number]) =>
    spec.widths
      .map(
        (width) =>
          `${asset(screenshotPath(locale, name, theme, width, format))} ${width}w`,
      )
      .join(', ')
  const largest = spec.widths[spec.widths.length - 1]
  return (
    <picture>
      {FORMATS.flatMap((format) => [
        <source
          key={`${format}-dark`}
          type={`image/${format}`}
          media="(prefers-color-scheme: dark)"
          srcSet={srcSet('dark', format)}
          sizes={sizes}
        />,
        <source
          key={`${format}-light`}
          type={`image/${format}`}
          srcSet={srcSet('light', format)}
          sizes={sizes}
        />,
      ])}
      <img
        src={asset(screenshotPath(locale, name, 'light', largest, 'webp'))}
        alt={alt}
        width={spec.width}
        height={spec.height}
        loading={eager ? 'eager' : 'lazy'}
        fetchPriority={eager ? 'high' : undefined}
        decoding="async"
        className={`block ${className || 'h-auto w-full'}`}
      />
    </picture>
  )
}
