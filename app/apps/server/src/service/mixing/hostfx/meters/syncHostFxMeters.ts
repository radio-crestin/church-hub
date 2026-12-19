import { isWatchedByAnyone } from '../../meters/meterWatches'
import { activeEngineSlots } from '../engine/activeEngineSlots'
import { callEngine } from '../engine/callEngine'

/** Whether the engine sends its meters now. */
let metering = false

/** The engine forgot: its process stopped. */
export function resetHostFxMeters(): void {
  metering = false
}

/**
 * The engine sends its meters only while a page watches the `hostfx` set
 * and a slot runs; nothing flows otherwise.
 */
export async function syncHostFxMeters(): Promise<void> {
  const wanted = isWatchedByAnyone('hostfx') && activeEngineSlots.size > 0
  if (wanted === metering) return
  metering = wanted
  // An engine with no slot sends nothing: it isn't asked (or started) to stop.
  if (activeEngineSlots.size > 0) await callEngine('fx.meters', { on: wanted })
}
