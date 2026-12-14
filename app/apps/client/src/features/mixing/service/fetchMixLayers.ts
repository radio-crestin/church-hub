import { mixingRequest } from './mixingRequest'
import type { MixLayer } from '../types'

/** The default mix and every override. */
export function fetchMixLayers(): Promise<MixLayer[]> {
  return mixingRequest<MixLayer[]>('mixes')
}
