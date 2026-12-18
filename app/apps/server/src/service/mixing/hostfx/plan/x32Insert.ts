import { check, inRange } from './check'
import type { PlanBuilder } from './PlanBuilder'
import { x32CardInputs } from './x32CardInputs'
import { text } from '../../planText/planText'
import type { EngineMapping, HostFxRequest, SlotClaim } from '../types'

/** An X32 insert: channel N comes back on USB N and goes out on USB N; its block of 8 moves to the card. */
export function x32Insert(
  plan: PlanBuilder,
  request: HostFxRequest,
  others: SlotClaim[],
): { engine: EngineMapping; returns: number[] } {
  const channel = request.channel
  check(inRange(channel, 32), 'On X32 an insert goes on channel 1-32.')
  check(
    request.usbSend === undefined || request.usbSend === channel,
    `On X32 channel ${channel} comes back on USB ${channel} and goes out on USB ${channel} (the card moves in blocks of 8): leave usbSend out.`,
  )
  const passthrough = x32CardInputs(plan, [channel], others)
  plan.notes.push(text('note.x32Insert', { channel }))
  return {
    engine: { inputs: [channel], outputs: [channel], passthrough },
    returns: [],
  }
}
