import { useTranslation } from 'react-i18next'

import type { SettingsStatus } from '~/features/settings/registry'
import { useHlsConfig } from './useHlsConfig'

/** HLS & S3's state beside its name in the settings: on or off. */
export function useHlsSettingsStatus(): SettingsStatus | undefined {
  const { t } = useTranslation('livestream')
  const { config, isLoading } = useHlsConfig()
  if (isLoading) return undefined
  return config?.isEnabled
    ? { tone: 'ok', label: t('settingsPages.status.on') }
    : { tone: 'off', label: t('settingsPages.status.off') }
}
