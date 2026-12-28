import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'

/** The link's name, a word on it (`note`), and under them the link itself. */
export function YouTubeLinkRow({
  note,
  children,
}: {
  note?: ReactNode
  children: ReactNode
}) {
  const { t } = useTranslation('livestream')
  return (
    <div className="shrink-0 space-y-1.5">
      <p className="truncate text-sm text-fg-label">
        {t('broadcast.link')}
        {note}
      </p>
      {children}
    </div>
  )
}
