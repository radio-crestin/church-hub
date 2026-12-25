import { useTranslation } from 'react-i18next'

import { useIsPhone } from '~/hooks/useIsPhone'
import { usePermissions } from '~/provider/permissions-provider'
import { PageHeader } from '~/ui/page'
import { BroadcastInfo } from './BroadcastInfo'
import { LivestreamGuideButton } from './guide/LivestreamGuideButton'
import { LivestreamPhoneMenu } from './guide/LivestreamPhoneMenu'
import { SceneGrid } from './SceneGrid'
import { StreamControls } from './StreamControls'
import { StreamSourceStatus } from './StreamSourceStatus'
import { LivestreamSettingsLinks } from './toolbar/LivestreamSettingsLinks'
import { HlsLivePanel, WatchPageCard } from '../hls'
import { useStreamSourceConfig } from '../hooks'

export function LiveStreamPage() {
  const { t } = useTranslation('livestream')
  const isPhone = useIsPhone()

  // A camera stream has no OBS, so no scenes to switch.
  const { config } = useStreamSourceConfig()
  const showScenes = config?.source !== 'camera'
  // The page is livestream.use; its setup lives in the settings.
  const canViewSettings = usePermissions().hasPermission('settings.view')

  return (
    <div className="flex flex-col gap-4 h-full lg:overflow-hidden">
      <PageHeader
        title={t('title')}
        actions={
          <>
            <StreamControls />
            {isPhone ? <LivestreamPhoneMenu /> : <LivestreamGuideButton />}
          </>
        }
      />

      {canViewSettings && <LivestreamSettingsLinks />}

      <StreamSourceStatus />

      <div className="flex flex-1 flex-col gap-4 *:shrink-0 lg:gap-6 lg:overflow-auto">
        <BroadcastInfo />
        <HlsLivePanel />

        {showScenes && <SceneGrid />}
        {/* Last: it waits for the hub, and must not push the scenes down. */}
        <WatchPageCard />
      </div>
    </div>
  )
}
