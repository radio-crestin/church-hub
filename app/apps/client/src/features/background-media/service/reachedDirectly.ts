import { isMobile, isTauri } from '~/config'
import { isTunnelOpen } from '~/features/remote-access/tunnel/tunnelState'

/** The PC is reached over plain HTTP, so an upload's bytes sent can be counted (an XMLHttpRequest). */
export const reachedDirectly = () =>
  !isTunnelOpen() && !(isTauri() && isMobile())
