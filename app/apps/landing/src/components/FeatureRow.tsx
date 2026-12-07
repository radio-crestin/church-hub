import { Screenshot } from './Screenshot'
import type { ScreenshotName } from '../screenshots'

interface FeatureRowProps {
  id: string
  title: string
  body: string
  screenshot: ScreenshotName
  alt: string
  /** The screenshot on the left instead of the right (desktop). */
  flip?: boolean
}

/** One feature: its claim beside the app screen that proves it. */
export function FeatureRow({
  id,
  title,
  body,
  screenshot,
  alt,
  flip = false,
}: FeatureRowProps) {
  return (
    <article
      aria-labelledby={id}
      className="grid items-center gap-6 md:grid-cols-12 md:gap-12"
    >
      <div className={`md:col-span-4 ${flip ? 'md:order-2' : ''}`}>
        <h3 id={id} className="heading-3">
          {title}
        </h3>
        <p className="body-text mt-3">{body}</p>
      </div>
      <figure className={`shot md:col-span-8 ${flip ? 'md:order-1' : ''}`}>
        <Screenshot
          name={screenshot}
          alt={alt}
          sizes="(min-width: 1248px) 784px, (min-width: 768px) 64vw, calc(100vw - 32px)"
        />
      </figure>
    </article>
  )
}
