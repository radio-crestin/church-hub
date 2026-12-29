import { useTranslation } from 'react-i18next'

import { SettingsSection } from '~/features/settings/components/SettingsSection'
import { VoiceIsolatorFiles } from './VoiceIsolatorFiles'
import { useVoiceIsolator } from '../hooks/useVoiceIsolator'

/** While the voice isolator lacks its files: the way to download them, also before any effect is used. */
export function VoiceIsolatorSettings() {
  const { t } = useTranslation('mixing')
  const { data } = useVoiceIsolator()
  if (!data || data.installed) return null
  return (
    <SettingsSection
      title={t('hostFx.voiceIsolator.title')}
      testId="hostfx-voice-isolator"
    >
      <VoiceIsolatorFiles />
    </SettingsSection>
  )
}
