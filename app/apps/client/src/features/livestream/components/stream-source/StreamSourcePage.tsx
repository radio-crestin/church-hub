import { Lock } from 'lucide-react'
import { useTranslation } from 'react-i18next'

import { SettingsSubpage } from '~/features/settings'
import { BroadcastMixSection } from './BroadcastMixSection'
import { CameraSourceSection } from './CameraSourceSection'
import { RelaySourceSection } from './RelaySourceSection'
import { SourcePickerSection } from './SourcePickerSection'
import { StreamSourceStatus } from './StreamSourceStatus'
import { useStreaming, useStreamSourceConfig } from '../../hooks'

/** Livestream › Stream source: where the stream's video comes from. */
export function StreamSourcePage() {
  const { t } = useTranslation('livestream')
  const { config, loadError } = useStreamSourceConfig()
  // While a stream runs, its source stays as it started.
  const { isLive } = useStreaming()

  return (
    <SettingsSubpage
      title={t('sourceSettings.title')}
      testId="stream-source-page"
    >
      {loadError && (
        <p role="alert" className="text-sm font-medium text-fg">
          {t('sourceSettings.loadFailed', { error: loadError.message })}
        </p>
      )}
      {isLive && (
        <p
          className="flex items-center gap-2 text-sm font-medium text-fg"
          data-testid="stream-source-locked"
        >
          <Lock size={16} strokeWidth={1.5} aria-hidden className="shrink-0" />
          {t('sourceSettings.source.stopFirst')}
        </p>
      )}
      <StreamSourceStatus />
      {config && (
        <>
          <SourcePickerSection config={config} locked={isLive} />
          {config.source === 'obs-relay' && (
            <RelaySourceSection config={config} locked={isLive} />
          )}
          {config.source === 'camera' && (
            <CameraSourceSection config={config} locked={isLive} />
          )}
          <BroadcastMixSection />
        </>
      )}
    </SettingsSubpage>
  )
}
