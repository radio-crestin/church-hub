import type { RingOutRaise } from './types'
import { MixingInputError } from '../../console/mixingErrors'
import type { MixTarget, StripTarget } from '../../types'

/** The fader a ring-out raises: the mic's send into the bus (its channel fader into the main), or the mix's own. */
export function raiseTarget(
  micChannel: number,
  into: StripTarget,
  raise: RingOutRaise,
): MixTarget {
  if (into.kind !== 'bus' && into.kind !== 'main') {
    throw new MixingInputError(
      'A ring-out goes into a bus (a wedge) or the main: the mix whose speaker the mic hears',
    )
  }
  if (raise === 'output') return into
  return into.kind === 'main'
    ? { kind: 'channel', number: micChannel }
    : { kind: 'send', channel: micChannel, bus: into.number }
}
