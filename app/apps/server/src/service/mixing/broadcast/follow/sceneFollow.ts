import { mixingLogger } from '../../logger'
import { broadcastRun } from '../engine/broadcastRun'
import { callBroadcast } from '../engine/callBroadcast'

/** The OBS scene on program (null: OBS went) reaches the running broadcast mix, whose profile may follow it. */
export function followBroadcastScene(scene: string | null): void {
  if (!broadcastRun().running) return
  callBroadcast('scene', { scene }).catch((error) =>
    mixingLogger.warn('The broadcast mix missed an OBS scene', {
      scene,
      error: String(error),
    }),
  )
}
