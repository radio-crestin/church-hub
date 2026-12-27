import { useTranslation } from 'react-i18next'

import type { SettingsStatus } from '~/features/settings/registry'
import { useMixingTool } from './useMixingTool'
import type { HearingSettings } from '../hearingTypes'

/** Settings › Mixing › Listening and analysis's state: off, or the provider clips go to. */
export function useHearingSettingsStatus(): SettingsStatus | undefined {
  const { t } = useTranslation('mixing')
  const { data } = useMixingTool<HearingSettings>(
    'analysis',
    'app_hearing_settings',
  )
  if (!data) return undefined
  return data.allowed
    ? {
        tone: 'ok',
        label: t(`agents.hearing.providers.${data.provider}`),
      }
    : { tone: 'off', label: t('agents.hearing.off') }
}
