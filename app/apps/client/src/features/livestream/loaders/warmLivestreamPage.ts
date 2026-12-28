import { hasPcMedia } from '~/features/app-runtime'
import { cacheQuery } from '~/features/navigation/service/cacheQuery'
import { warmFirstScreen } from '~/features/navigation/service/warmFirstScreen'
import i18n from '~/i18n/config'
import { signedInUserHas } from '~/provider/signedInUser'
import { hlsConfigQuery } from '../hls/hooks/useHlsConfig'
import { hlsStatusQuery } from '../hls/hooks/useHlsStatus'
import { broadcastMessageQuery } from '../hooks/useBroadcastMessage'
import { obsStatusQuery } from '../hooks/useOBSConnection'
import { obsScenesQuery } from '../hooks/useOBSScenes'
import { streamEngineStatusQuery } from '../hooks/useStreamEngineStatus'
import { activeBroadcastQuery } from '../hooks/useStreaming'
import { streamSourceConfigQuery } from '../hooks/useStreamSourceConfig'
import { youTubeAuthQuery } from '../hooks/useYouTubeAuth'
import { canReadStreamSetup } from '../utils/canReadStreamSetup'

/**
 * Live Stream's first screen: its watch card's texts (not the shell's), the
 * stream source and its state, the broadcast, OBS and its scenes, YouTube
 * and HLS. All the church computer's (or the demo's stand-ins): with
 * neither, the page says so instead (PcOnlyPageGate). The broadcast and the
 * scenes only for who may read them. The card's videos come from the hub:
 * the page never waits for them.
 */
export function warmLivestreamPage(): Promise<void> {
  if (!hasPcMedia()) return Promise.resolve()
  const setup = canReadStreamSetup(signedInUserHas('settings.view'))
    ? [cacheQuery(activeBroadcastQuery()), cacheQuery(obsScenesQuery(false))]
    : []
  return warmFirstScreen([
    i18n.loadNamespaces('videos'),
    cacheQuery(streamSourceConfigQuery()),
    cacheQuery(streamEngineStatusQuery()),
    ...setup,
    cacheQuery(broadcastMessageQuery(null)),
    cacheQuery(obsStatusQuery()),
    cacheQuery(youTubeAuthQuery()),
    cacheQuery(hlsConfigQuery()),
    cacheQuery(hlsStatusQuery()),
  ])
}
