import { useTranslation } from 'react-i18next'

/** Said under a form whose link is for the church network, while it is off. */
export function LanAccessTurnsOnNote() {
  const { t } = useTranslation('settings')
  return (
    <p data-testid="lan-access-turns-on" className="text-sm text-fg-hint">
      {t('lanAccess.why')}
    </p>
  )
}
