import { serviceLiveNow } from '../../measure/live/serviceLiveNow'
import { broadcastRun } from '../engine/broadcastRun'
import type { BroadcastSaved } from '../types'

/** The broadcast mix is on air: a service is live, or the mix runs and goes out somewhere. */
export function onAirNow(saved: BroadcastSaved): boolean {
  return (
    serviceLiveNow() ||
    (broadcastRun().running && saved.config.output.target !== 'none')
  )
}
