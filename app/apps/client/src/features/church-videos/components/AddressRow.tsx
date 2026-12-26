import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'

import { CopyButton } from './CopyButton'

/** An address to give away: shown whole, copied with one press. */
export function AddressRow({
  url,
  testId,
  children,
}: {
  url: string
  testId: string
  /** The other buttons for it. */
  children?: ReactNode
}) {
  const { t } = useTranslation('videos')
  return (
    <div className="flex flex-wrap items-center gap-2">
      <code
        data-testid={testId}
        className="min-w-0 flex-1 basis-60 break-all rounded-lg bg-field px-3 py-1.5 font-mono text-xs/5 text-fg"
      >
        {url}
      </code>
      <CopyButton value={url} testId={`${testId}-copy`}>
        {t('copyLink')}
      </CopyButton>
      {children}
    </div>
  )
}
