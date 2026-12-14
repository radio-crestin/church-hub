import { mixingRequest } from './mixingRequest'
import type { MixLock } from '../types'

/** The parameters the operator holds. */
export function fetchMixLocks(): Promise<MixLock[]> {
  return mixingRequest<MixLock[]>('locks')
}
