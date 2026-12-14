import { mixingRequest } from './mixingRequest'
import type { FollowStatus } from '../types'

/** Whether the mix follows the service, and the layers that apply now. */
export function fetchFollowStatus(): Promise<FollowStatus> {
  return mixingRequest<FollowStatus>('following')
}
