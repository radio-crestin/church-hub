import { mixingRequest } from './mixingRequest'
import type { SoloLoopReport } from '../types'

/** The chosen console's solo loop, whether it is safe, and the USB sends carrying it. */
export function fetchSoloLoop(): Promise<SoloLoopReport> {
  return mixingRequest<SoloLoopReport>('solo-loop')
}
