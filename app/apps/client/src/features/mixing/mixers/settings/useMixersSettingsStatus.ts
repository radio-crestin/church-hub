import { useTranslation } from 'react-i18next'

import type { SettingsStatus } from '~/features/settings/registry'
import { useMixers } from '../hooks/useMixers'

/** The mixer in use and whether it answers, beside Mixers on the overview. */
export function useMixersSettingsStatus(): SettingsStatus | undefined {
  const { t } = useTranslation('mixing')
  const { data } = useMixers()
  if (!data) return undefined
  const inUse = data.find((mixer) => mixer.console && mixer.active)
  if (!inUse) return { tone: 'off', label: t('settingsPages.status.none') }
  return {
    tone: inUse.connected ? 'ok' : 'error',
    label: inUse.name ?? t('mixers.console'),
  }
}
