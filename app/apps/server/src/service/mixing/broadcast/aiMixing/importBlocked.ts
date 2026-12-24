import { serviceLiveNow } from '../../measure/live/serviceLiveNow'
import { onAirNow } from '../changes/onAirNow'
import { readBroadcast } from '../store/readBroadcast'

/** Why nothing can be imported now: a service is live, or the mix itself goes out; null: it can. */
export function importBlocked(): 'live' | 'onAir' | null {
  if (serviceLiveNow()) return 'live'
  return onAirNow(readBroadcast()) ? 'onAir' : null
}
