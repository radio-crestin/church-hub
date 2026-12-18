import { mixingRequest } from './mixingRequest'
import type { ListenStatus } from '../types'

/** Solos one strip alone on the phones; the console's other solos come back when it ends. */
export function startListen(strip: string): Promise<ListenStatus> {
  return mixingRequest<ListenStatus>('listen', { strip })
}
