import { hideAiMixing } from './hideAiMixing'
import { obsSoundSource } from './obsSoundSource'
import { rememberBefore } from './rememberBefore'
import { churchHubRoute } from './routes/churchHubRoute'
import { mixerRoute } from './routes/mixerRoute'
import { whyEmptyMix } from './routes/whyEmptyMix'
import { readObsSound } from './store/readObsSound'
import { upsertObsSound } from './store/upsertObsSound'
import { switchingObs } from './switchingObs'
import type { ObsSoundRoute, ObsSoundSource } from './types'
import type { BroadcastWriter } from '../../broadcast/changes/types'
import { serviceLiveNow } from '../../measure/live/serviceLiveNow'
import { playingMixerId } from '../../mixers/virtual/playingMixerId'
import { obsRequester } from '../obsRequester'
import { requireOwnSound } from '../owner/requireOwnSound'

const ROUTES: Record<ObsSoundSource, ObsSoundRoute> = {
  'church-hub': churchHubRoute,
  mixer: mixerRoute,
}

/**
 * The one place that sets whose sound OBS plays: the new one starts and OBS plays it, then the others stop, so OBS
 * is never silent; one that can't start leaves all as it was. While a service is live nothing is switched: the choice
 * waits until it ends (applyWaiting). An empty mix is refused then too, not only once the service is over. `mixerId`:
 * the virtual mixer to play, for `church-hub`; the one that plays, when not said.
 */
export async function applyObsSound(
  source: ObsSoundSource,
  writer: BroadcastWriter,
  mixerId: string = playingMixerId(),
): Promise<void> {
  const obs = obsRequester()
  await requireOwnSound(obs)
  if (serviceLiveNow()) {
    const isNow =
      source === (await obsSoundSource(obs)) &&
      (source !== 'church-hub' || mixerId === playingMixerId())
    const why = source === 'church-hub' && !isNow ? whyEmptyMix(mixerId) : null
    if (why) throw why
    upsertObsSound({
      waiting: isNow ? null : source,
      waitingMixer: isNow || source !== 'church-hub' ? null : mixerId,
      failed: null,
    })
    return
  }
  await switchingObs(async () => {
    const { before } = readObsSound()
    await rememberBefore(obs)
    try {
      await ROUTES[source].start(writer, mixerId)
    } catch (error) {
      if (!before) upsertObsSound({ before: null })
      throw error
    }
    upsertObsSound({
      source,
      waiting: null,
      waitingMixer: null,
      failed: null,
    })
    for (const [other, route] of Object.entries(ROUTES)) {
      if (other !== source) await route.stop(writer, source)
    }
    // The sound OBS had by itself, where that is an AI Mixing source: both would be heard.
    await hideAiMixing()
  })
}
