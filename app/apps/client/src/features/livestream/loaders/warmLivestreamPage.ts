import { hasChurchPc } from '~/features/app-runtime'
import { cacheQuery } from '~/features/navigation/service/cacheQuery'
import { warmFirstScreen } from '~/features/navigation/service/warmFirstScreen'
import { hlsConfigQuery } from '../hls/hooks/useHlsConfig'
import { hlsStatusQuery } from '../hls/hooks/useHlsStatus'
import { obsStatusQuery } from '../hooks/useOBSConnection'
import { obsScenesQuery } from '../hooks/useOBSScenes'
import { streamEngineStatusQuery } from '../hooks/useStreamEngineStatus'
import { activeBroadcastQuery } from '../hooks/useStreaming'
import { streamSourceConfigQuery } from '../hooks/useStreamSourceConfig'
import { youTubeAuthQuery } from '../hooks/useYouTubeAuth'

/**
 * Live Stream's first screen: the stream source and its state, the
 * broadcast, OBS and its scenes, YouTube and HLS. All the church computer's: with none
 * behind the app the page says so instead (PcOnlyPageGate).
 */
export function warmLivestreamPage(): Promise<void> {
  if (!hasChurchPc()) return Promise.resolve()
  return warmFirstScreen([
    cacheQuery(streamSourceConfigQuery()),
    cacheQuery(streamEngineStatusQuery()),
    cacheQuery(activeBroadcastQuery()),
    cacheQuery(obsStatusQuery()),
    cacheQuery(obsScenesQuery(false)),
    cacheQuery(youTubeAuthQuery()),
    cacheQuery(hlsConfigQuery()),
    cacheQuery(hlsStatusQuery()),
  ])
}
