import { Cable } from 'lucide-react'
import { useTranslation } from 'react-i18next'

import { SettingsSection } from '~/features/settings/components/SettingsSection'
import { useStreaming, useStreamSourceConfig } from '../../hooks'
import { ObsRelaySetupRow } from '../stream-source/ObsRelaySetupRow'

/** Whether OBS streams to Church Hub, where that is the stream's source: the rest is under Stream source. */
export function OBSStreamSection() {
  const { t } = useTranslation('livestream')
  const { config } = useStreamSourceConfig()
  const { isLive } = useStreaming()
  if (config?.source !== 'obs-relay') return null
  return (
    <SettingsSection
      title={t('sourceSettings.relay.title')}
      icon={Cable}
      testId="obs-settings-stream"
    >
      <ObsRelaySetupRow locked={isLive} />
    </SettingsSection>
  )
}
