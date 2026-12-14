import { mixingRequest } from './mixingRequest'
import type { MixState } from '../types'

/** The console's strips; refused (409) unless it is connected. */
export function fetchMixState(): Promise<MixState> {
  return mixingRequest<MixState>('state')
}
