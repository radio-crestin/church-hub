import { useTranslation } from 'react-i18next'

import { useAISearchSettingsStatus } from '~/features/ai-search/hooks'
import type { SettingsStatus } from '~/features/settings/registry'
import { useTranslations } from './useTranslations'

/**
 * The state of what each Bible settings page sets up, as the settings
 * overview and the settings sidebar show it; none while it loads.
 */

export function useBibleTranslationsSettingsStatus():
  | SettingsStatus
  | undefined {
  const { t } = useTranslation('bible')
  const { data: translations } = useTranslations()
  if (!translations) return undefined
  return {
    tone: translations.length ? 'ok' : 'off',
    label: t('settingsPages.status.translations', {
      count: translations.length,
    }),
  }
}

export function useBibleSearchSettingsStatus(): SettingsStatus | undefined {
  return useAISearchSettingsStatus('bible_ai_search_config')
}
