import { mixingRequest } from './mixingRequest'
import type { MixingSafety } from '../types'

export function fetchMixingSafety(): Promise<MixingSafety> {
  return mixingRequest<MixingSafety>('safety')
}
