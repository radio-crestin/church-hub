import { broadcastRun, setBroadcastRun } from './broadcastRun'
import { callBroadcast } from './callBroadcast'
import { emitMixingEvent } from '../../mixingEvents'
import { stopConsoleFollow } from '../follow/consoleFollow'
import { syncBroadcastMeters } from '../meters/syncBroadcastMeters'

/** Stops the broadcast mix when it runs (its feeds and taps go with it); `problem`: why, when it wasn't asked for. */
export async function stopBroadcast(
  problem: string | null = null,
): Promise<void> {
  if (!broadcastRun().running) return
  setBroadcastRun({ running: false, deviceId: null, problem })
  stopConsoleFollow()
  await callBroadcast('stop')
  void syncBroadcastMeters()
  emitMixingEvent({ type: 'broadcast' })
}
