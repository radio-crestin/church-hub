import { TriangleAlert } from 'lucide-react'
import { useTranslation } from 'react-i18next'

interface SharedThemeNoticeProps {
  /** Who else draws with the theme being edited; nothing shows for none. */
  names: string[]
}

/** The editor's warning that a change to this theme shows on others too. */
export function SharedThemeNotice({ names }: SharedThemeNoticeProps) {
  const { t } = useTranslation('presentation')
  if (names.length === 0) return null

  return (
    <p
      data-testid="shared-theme-notice"
      className="flex items-start gap-2 border-b border-warning/40 bg-warning-tint px-3 py-2 text-sm text-fg sm:px-4"
    >
      <TriangleAlert
        size={16}
        strokeWidth={1.5}
        className="mt-0.5 shrink-0 text-warning"
      />
      {t('quickScreenEdit.shared', { names: names.join(', ') })}
    </p>
  )
}
