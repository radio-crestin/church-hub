import { mixingRequest } from './mixingRequest'
import type { FollowStatus } from '../types'

/** Pauses the mix following the service, or resumes it. */
export function setFollowing(following: boolean): Promise<FollowStatus> {
  return mixingRequest<FollowStatus>('following', { following }, 'PUT')
}
