import { broadcastRun } from '../../broadcast/engine/broadcastRun'
import { MixingConflictError } from '../../console/mixingErrors'

/** What only the running mix can do (meters, a recording, a solo): refused while it is off. */
export function requireRunning(): void {
  if (broadcastRun().running) return
  throw new MixingConflictError(
    'The broadcast mix is not running: broadcast_enable starts it (a console must be connected)',
  )
}
