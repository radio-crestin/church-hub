import { obsSoundSource } from './obsSoundSource'
import { rememberBefore } from './rememberBefore'
import { aiMixingRoute } from './routes/aiMixingRoute'
import { churchHubRoute } from './routes/churchHubRoute'
import { mixerRoute } from './routes/mixerRoute'
import { readObsSound } from './store/readObsSound'
import { upsertObsSound } from './store/upsertObsSound'
import { switchingObs } from './switchingObs'
import type { ObsSoundRoute, ObsSoundSource } from './types'
import type { BroadcastWriter } from '../../broadcast/changes/types'
import { serviceLiveNow } from '../../measure/live/serviceLiveNow'
import { obsRequester } from '../obsRequester'

const ROUTES: Record<ObsSoundSource, ObsSoundRoute> = {
  'ai-mixing': aiMixingRoute,
  'church-hub': churchHubRoute,
  mixer: mixerRoute,
}

/**
 * The one place that sets whose sound OBS plays: the new one starts and OBS plays it, then the others stop, so OBS
 * is never silent; one that can't start leaves all as it was. While a service is live nothing is switched: the choice
 * waits until it ends (applyWaiting).
 */
export async function applyObsSound(
  source: ObsSoundSource,
  writer: BroadcastWriter,
): Promise<void> {
  const obs = obsRequester()
  if (serviceLiveNow()) {
    const now = await obsSoundSource(obs)
    upsertObsSound({ waiting: source === now ? null : source, failed: null })
    return
  }
  await switchingObs(async () => {
    const { before } = readObsSound()
    await rememberBefore(obs)
    try {
      await ROUTES[source].start(writer)
    } catch (error) {
      if (!before) upsertObsSound({ before: null })
      throw error
    }
    upsertObsSound({ source, waiting: null, failed: null })
    for (const [other, route] of Object.entries(ROUTES)) {
      if (other !== source) await route.stop(writer, source)
    }
  })
}
