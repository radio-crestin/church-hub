import { soloLoopChannels } from './soloLoopChannels'
import { soloLoopUsbSends } from './soloLoopUsbSends'
import type { SoloLoop } from './types'
import type { RoutingSnapshot } from '../routing/types'

/** The loop channels some USB send carries: what Listen can still hear. */
export function soloLoopChannelsHeard(
  snapshot: RoutingSnapshot,
  loop: SoloLoop | undefined,
): number[] {
  return soloLoopChannels(loop).filter(
    (channel) =>
      soloLoopUsbSends(snapshot, { ...loop, channels: [channel] }).length > 0,
  )
}
