import { useTranslation } from 'react-i18next'

import type { SettingsStatus } from '~/features/settings/registry'
import { useAISearchSettings } from './useAISearchSettings'
import type { AISearchConfigKey } from '../types'

/** Whether AI search is on, for the settings page holding it; none while loading. */
export function useAISearchSettingsStatus(
  configKey: AISearchConfigKey,
): SettingsStatus | undefined {
  const { t } = useTranslation('settings')
  const { isLoading, isEnabled } = useAISearchSettings(configKey)
  if (isLoading) return undefined
  return isEnabled
    ? { tone: 'ok', label: t('sections.aiSearch.status.on') }
    : { tone: 'off', label: t('sections.aiSearch.status.off') }
}
