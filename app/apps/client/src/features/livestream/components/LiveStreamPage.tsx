import { useTranslation } from 'react-i18next'

import { useIsPhone } from '~/hooks/useIsPhone'
import { usePermissions } from '~/provider/permissions-provider'
import { PageHeader } from '~/ui/page'
import { LivestreamGuideButton } from './guide/LivestreamGuideButton'
import { LivestreamPhoneMenu } from './guide/LivestreamPhoneMenu'
import { SceneGrid } from './SceneGrid'
import { StreamStatusStrip } from './StreamStatusStrip'
import { StreamControls } from './stream-button/StreamControls'
import { LivestreamSettingsLinks } from './toolbar/LivestreamSettingsLinks'
import { YouTubeSection } from './youtube-video/YouTubeSection'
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
        actions={isPhone ? <LivestreamPhoneMenu /> : <LivestreamGuideButton />}
      />

      {canViewSettings && <LivestreamSettingsLinks />}

      {/* Each part has its place and its height, whatever the livestream does:
          nothing under them moves. */}
      <div className="@container shrink-0">
        <div className="flex flex-col gap-4 @2xl:flex-row-reverse">
          <StreamControls />
          <YouTubeSection />
        </div>
      </div>
      <StreamStatusStrip />

      <div className="flex flex-1 flex-col gap-4 *:shrink-0 lg:gap-6 lg:overflow-auto">
        {showScenes && <SceneGrid />}
        {/* Last: they come and go, and must not push the scenes down. */}
        <HlsLivePanel />
        <WatchPageCard />
      </div>
    </div>
  )
}
