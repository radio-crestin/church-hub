import { useTranslation } from 'react-i18next'

/** Marks a demo mixer, so nobody takes it for a real one. */
export function DemoBadge() {
  const { t } = useTranslation('mixing')
  return (
    <span
      data-testid="mixer-demo-badge"
      className="shrink-0 rounded-md border border-line-strong px-1.5 text-xs font-medium text-fg-label"
    >
      {t('mixersPage.demoBadge')}
    </span>
  )
}
