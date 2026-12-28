import { broadcastRun } from '../../broadcast/engine/broadcastRun'
import { MixingConflictError } from '../../console/mixingErrors'
import { playingMixerId } from '../../mixers/virtual/playingMixerId'

/** What only a running mix can do (meters, a recording, a solo): refused while this virtual mixer doesn't play. */
export function requireRunning(mixerId: string): void {
  if (broadcastRun().running && mixerId === playingMixerId()) return
  throw new MixingConflictError(
    'This virtual mixer is not running: broadcast_enable starts it (one plays at a time)',
  )
}
