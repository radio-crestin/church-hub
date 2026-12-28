import type { BroadcastWriter } from '../../broadcast/changes/types'
import type { MixerTarget, MixValue } from '../../types'

/**
 * A setting of a mixer itself, not of its sound: `saved` (the whole of it as JSON, '' while it doesn't exist: added,
 * removed), `configuration/<id>` (a saved configuration of it, whole, the same way), `name`, `roomId`, a console's `address` and `soloLoop`, a virtual mixer's `sourceConsoleId`.
 */
export interface MixerValue extends MixValue {
  target: MixerTarget
}

/** Who adds, changes or removes a mixer, as the change log names them. */
export type MixerWriter = Omit<BroadcastWriter, 'gesture' | 'approved'>
