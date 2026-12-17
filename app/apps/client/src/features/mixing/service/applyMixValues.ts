import { mixingRequest } from './mixingRequest'
import type { MixValue } from '../types'
import type { MixGesture } from '../utils/createMixWriter'

/** Writes the values to the console in order (needs mixing.control); a drag's moves carry its gesture, so it is logged as one change. */
export function applyMixValues(
  changes: MixValue[],
  gesture?: MixGesture,
): Promise<unknown> {
  return mixingRequest('apply', gesture ? { changes, gesture } : { changes })
}
