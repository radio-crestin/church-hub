import { useTranslation } from 'react-i18next'

import { SettingsSubpage } from '~/features/settings'
import { CameraSourceSection } from './CameraSourceSection'
import { RelaySourceSection } from './RelaySourceSection'
import { SourcePickerSection } from './SourcePickerSection'
import { useStreaming, useStreamSourceConfig } from '../../hooks'

/** Livestream › Stream source: where the stream's video comes from. */
export function StreamSourcePage() {
  const { t } = useTranslation('livestream')
  const { config } = useStreamSourceConfig()
  // While a stream runs, its source stays as it started.
  const { isLive } = useStreaming()

  return (
    <SettingsSubpage
      title={t('sourceSettings.title')}
      description={t('sourceSettings.subtitle')}
      testId="stream-source-page"
    >
      {config && (
        <>
          <SourcePickerSection config={config} locked={isLive} />
          {config.source === 'obs-relay' && (
            <RelaySourceSection config={config} locked={isLive} />
          )}
          {config.source === 'camera' && (
            <CameraSourceSection config={config} locked={isLive} />
          )}
        </>
      )}
    </SettingsSubpage>
  )
}
