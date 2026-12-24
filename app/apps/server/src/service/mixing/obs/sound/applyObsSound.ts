import { aiMixingRoute } from './routes/aiMixingRoute'
import { churchHubRoute } from './routes/churchHubRoute'
import { upsertObsSound } from './store/upsertObsSound'
import type { ObsSoundRoute, ObsSoundSource } from './types'
import type { BroadcastWriter } from '../../broadcast/changes/types'
import { MixingConflictError } from '../../console/mixingErrors'
import { serviceLiveNow } from '../../measure/live/serviceLiveNow'
import { text } from '../../planText/planText'
import { obsRequester } from '../obsRequester'

const ROUTES: Record<ObsSoundSource, ObsSoundRoute> = {
  'ai-mixing': aiMixingRoute,
  'church-hub': churchHubRoute,
}

let switching = false

/**
 * The one place that sets whose sound OBS plays: the new one starts and OBS plays it, then the others stop, so OBS
 * is never silent; one that can't start leaves all as it was. Refused while a service is live, whichever way.
 */
export async function applyObsSound(
  source: ObsSoundSource,
  writer: BroadcastWriter,
): Promise<void> {
  if (serviceLiveNow()) {
    throw new MixingConflictError(
      "A service is live: OBS's sound is switched once it ends.",
      text('obsSound.live'),
    )
  }
  if (switching) {
    throw new MixingConflictError(
      "OBS's sound is being switched already.",
      text('obsSound.switching'),
    )
  }
  obsRequester()
  switching = true
  try {
    await ROUTES[source].start(writer)
    upsertObsSound({ source })
    for (const [other, route] of Object.entries(ROUTES)) {
      if (other !== source) await route.stop(writer)
    }
  } finally {
    switching = false
  }
}
