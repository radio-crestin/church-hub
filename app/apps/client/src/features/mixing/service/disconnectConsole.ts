import { mixingRequest } from './mixingRequest'
import type { MixingStatus } from '../types'

/** Disconnects and forgets the console. */
export function disconnectConsole(): Promise<MixingStatus> {
  return mixingRequest<MixingStatus>('disconnect', {})
}
