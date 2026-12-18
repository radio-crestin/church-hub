import type { SlotClaim } from '../../hostfx/types'
import { readMonitorRoutings } from '../store/readMonitorRoutings'

/** The console's monitor routings as claims, so Host FX and the other monitors plan around them. */
export function monitorClaims(
  consoleId: string,
  exceptMixKey?: string,
): SlotClaim[] {
  return readMonitorRoutings(consoleId)
    .filter((routing) => routing.mixKey !== exceptMixKey)
    .map((routing) => ({
      slotId: `monitor:${routing.mixKey}`,
      name: `monitor ${routing.label}`,
      requires: routing.requires,
      engine: { inputs: routing.usbChannels, outputs: [], passthrough: [] },
    }))
}
