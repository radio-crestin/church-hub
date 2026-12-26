import { useTranslation } from 'react-i18next'

import { SwitchRow } from '~/ui/switch/SwitchRow'
import { useCountdownSetting } from '../hooks/useCountdownSetting'

/** Settings › Presentations: the countdown before the service, off by default. */
export function CountdownSettings() {
  const { t } = useTranslation('countdown')
  const { enabled, setEnabled } = useCountdownSetting()

  return (
    <SwitchRow
      label={t('settings.label')}
      description={t('settings.description')}
      checked={enabled}
      onCheckedChange={setEnabled}
      testId="presentations-countdown"
    />
  )
}
