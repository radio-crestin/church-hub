import { mixingRequest } from '../../service/mixingRequest'
import type { MonitorStatus } from '../types'

/** The mixes Monitor audio can stream, the solo loop, and who listens. */
export function fetchMonitor(): Promise<MonitorStatus> {
  return mixingRequest<MonitorStatus>('monitor')
}
