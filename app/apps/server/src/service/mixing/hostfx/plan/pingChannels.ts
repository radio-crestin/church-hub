import { blockChannels } from '../../routing/blockChannels'
import { blockOf } from '../../routing/blockOf'
import type { RoutingKind } from '../../routing/types'
import type { EngineMapping, PingPlan } from '../types'

const firstOf = (channel: number) =>
  blockChannels(blockOf(channel))[0] as number

/**
 * Where the engine sends the latency ping (USB out) and hears it come back
 * (USB in). X32: the send's card block carries the card's own inputs for the
 * ping, so it comes back at the return's offset in that block.
 */
export function pingChannels(
  kind: RoutingKind,
  engine: EngineMapping,
): PingPlan['ping'] {
  const usb = engine.inputs[0] as number
  const back = engine.outputs[0] as number
  if (kind === 'xair') return { engineWrites: back, engineReads: usb }
  return {
    engineWrites: back,
    engineReads: firstOf(usb) + (back - firstOf(back)),
  }
}
