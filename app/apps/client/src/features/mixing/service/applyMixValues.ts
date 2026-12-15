import { mixingRequest } from './mixingRequest'
import type { MixValue } from '../types'

/** Writes the values to the console in order (needs mixing.control; `confirmed` for routing, preamp gain and 48 V). */
export function applyMixValues(
  changes: MixValue[],
  confirmed = false,
): Promise<unknown> {
  return mixingRequest(
    'apply',
    confirmed ? { changes, confirm: true } : { changes },
  )
}
