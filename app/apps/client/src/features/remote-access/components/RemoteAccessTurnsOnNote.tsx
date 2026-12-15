import { useTranslation } from 'react-i18next'

/** Said under an invite's form while "Access from anywhere" is off. */
export function RemoteAccessTurnsOnNote() {
  const { t } = useTranslation('settings')
  return (
    <p data-testid="remote-access-turns-on" className="text-sm text-fg-hint">
      {t('sections.phones.remote.turnsOnWithLink')}
    </p>
  )
}
