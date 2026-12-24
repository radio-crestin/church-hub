import { Image } from 'lucide-react'
import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'

interface ShownFrameProps {
  /** What it shows ("Lead Vox"); none when the row around it says so. */
  label?: string
  /** Its kind, for screen readers when there is no label ("EQ"). */
  kind: string
  testId: string
  children: ReactNode
}

/**
 * One of the mixer's controls drawn as a picture of values (an agent's, a
 * change's): labelled as such, for the eye and for screen readers, as it
 * never changes the mixer.
 */
export function ShownFrame({ label, kind, testId, children }: ShownFrameProps) {
  const { t } = useTranslation('mixing')
  return (
    <figure
      data-testid={testId}
      data-shown-control="true"
      aria-label={t('shown.aria', { name: label ?? kind })}
      className="flex min-w-0 flex-col gap-2"
    >
      <figcaption className="flex min-w-0 items-center gap-2">
        {label && (
          <span className="min-w-0 truncate text-sm font-medium text-fg">
            {label}
          </span>
        )}
        <span
          data-tooltip={t('shown.pictureHint')}
          className="ml-auto inline-flex shrink-0 items-center gap-1 rounded bg-field px-1.5 py-0.5 text-xs text-fg-hint"
        >
          <Image strokeWidth={1.75} className="h-3 w-3" aria-hidden="true" />
          {t('shown.picture')}
        </span>
      </figcaption>
      {children}
    </figure>
  )
}
