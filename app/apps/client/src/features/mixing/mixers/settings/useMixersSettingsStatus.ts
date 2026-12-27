import { useTranslation } from 'react-i18next'

import type { SettingsStatus } from '~/features/settings/registry'
import { useMixers } from '../hooks/useMixers'
import { mixerName } from '../virtual/utils/mixerName'

/** The console in use and whether it answers, else the virtual mixer that is on, beside Devices on the overview. */
export function useMixersSettingsStatus(): SettingsStatus | undefined {
  const { t } = useTranslation('mixing')
  const { data } = useMixers()
  if (!data) return undefined
  const inUse = data.find((mixer) => mixer.console && mixer.active)
  if (!inUse) {
    const playing = data.find((mixer) => mixer.virtual?.enabled)
    if (playing) return { tone: 'ok', label: mixerName(playing, t) }
    return { tone: 'off', label: t('settingsPages.status.none') }
  }
  return {
    tone: inUse.connected ? 'ok' : 'error',
    label: inUse.name ?? t('mixers.console'),
  }
}
