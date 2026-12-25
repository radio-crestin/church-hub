import { useTranslation } from 'react-i18next'

/** Said under an invite's form while making the link connects the church. */
export function CloudTurnsOnNote() {
  const { t } = useTranslation('settings')
  return (
    <p data-testid="cloud-turns-on" className="text-sm text-fg-hint">
      {t('sections.cloudDevices.turnsOnWithLink')}
    </p>
  )
}
