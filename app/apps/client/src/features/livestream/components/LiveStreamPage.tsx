import { useTranslation } from 'react-i18next'

import { usePermissions } from '~/provider/permissions-provider'
import { PageHeader } from '~/ui/page'
import { BroadcastInfo } from './BroadcastInfo'
import { LivestreamGuideButton } from './guide/LivestreamGuideButton'
import { SceneGrid } from './SceneGrid'
import { StreamControls } from './StreamControls'
import { StreamSourceStatus } from './StreamSourceStatus'
import { LivestreamSettingsLinks } from './toolbar/LivestreamSettingsLinks'
import { HlsLivePanel } from '../hls'
import { useLivestreamWebSocket, useStreamSourceConfig } from '../hooks'

export function LiveStreamPage() {
  const { t } = useTranslation('livestream')

  useLivestreamWebSocket()
  // A camera stream has no OBS, so no scenes to switch.
  const { config } = useStreamSourceConfig()
  const showScenes = config?.source !== 'camera'
  // The page is livestream.use; its setup lives in the settings.
  const canViewSettings = usePermissions().hasPermission('settings.view')

  return (
    <div className="flex flex-col gap-4 h-full lg:overflow-hidden overflow-auto scrollbar-thin">
      <PageHeader
        title={t('title')}
        actions={
          <>
            <StreamControls />
            <LivestreamGuideButton />
          </>
        }
      />

      {canViewSettings && <LivestreamSettingsLinks />}

      <StreamSourceStatus />

      <div className="space-y-4 lg:space-y-6 flex-1 lg:overflow-auto">
        <BroadcastInfo />
        <HlsLivePanel />

        {showScenes && (
          <div className="rounded-xl border border-line bg-panel p-4">
            <SceneGrid />
          </div>
        )}
      </div>
    </div>
  )
}
