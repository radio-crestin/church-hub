import { mixingRequest } from './mixingRequest'
import type { ListenStatus } from '../types'

/** The strip soloed alone on the phones, or null. */
export function fetchListen(): Promise<ListenStatus | null> {
  return mixingRequest<ListenStatus | null>('listen')
}
