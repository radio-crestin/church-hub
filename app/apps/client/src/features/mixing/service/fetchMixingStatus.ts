import { mixingRequest } from './mixingRequest'
import type { MixingStatus } from '../types'

export function fetchMixingStatus(): Promise<MixingStatus> {
  return mixingRequest<MixingStatus>('status')
}
