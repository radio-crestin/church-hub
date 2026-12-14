import { mixingRequest } from './mixingRequest'
import type { MixValue } from '../types'

/** Writes the values to the console in order (needs mixing.control). */
export function applyMixValues(changes: MixValue[]): Promise<unknown> {
  return mixingRequest('apply', { changes })
}
