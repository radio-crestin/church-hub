import { useTranslation } from 'react-i18next'

import { SwitchRow } from '~/ui/switch/SwitchRow'
import { useAppAutostart } from '../useAppAutostart'

/**
 * "Open Church Hub when the computer starts". Shown in the desktop app only.
 * A presentation set to start with Church Hub then begins on its own.
 */
export function AutostartSwitch() {
  const { t } = useTranslation('settings')
  const { enabled, change } = useAppAutostart()

  if (enabled === null) return null

  return (
    <SwitchRow
      label={t('sections.startup.openOnLogin')}
      description={t('sections.startup.openOnLoginDescription')}
      checked={enabled}
      onCheckedChange={change}
      testId="autostart-switch"
    />
  )
}
