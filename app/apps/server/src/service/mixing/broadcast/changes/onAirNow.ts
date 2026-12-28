import { serviceLiveNow } from '../../measure/live/serviceLiveNow'
import { broadcastRun } from '../engine/broadcastRun'
import { readBroadcast } from '../store/readBroadcast'

/** The virtual mixer that plays is on air: a service is live, or its mix runs and goes out somewhere. */
export function onAirNow(): boolean {
  return (
    serviceLiveNow() ||
    (broadcastRun().running && readBroadcast().config.output.target !== 'none')
  )
}
