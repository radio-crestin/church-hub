import { activeLayers, effectiveMix } from './effectiveMix'
import { isFollowing } from './followingSwitch'
import { getServiceMoment } from './serviceMoment'
import type { FollowState, FollowStatus } from './types'
import { getMixingStatus } from '../console/consoleConnection'

function followState(following: boolean): FollowState {
  if (!following) return 'paused'
  return getMixingStatus().state === 'connected' ? 'following' : 'disconnected'
}

/** Whether the mix follows the service, where the service is, the layers that apply and the mix they make. */
export function followStatus(): FollowStatus {
  const following = isFollowing()
  const moment = getServiceMoment()
  const layers = activeLayers(moment)
  return {
    following,
    state: followState(following),
    moment,
    activeLayers: layers.map(({ scope, key }) => ({ scope, key })),
    effective: [...effectiveMix(layers).values()],
  }
}
