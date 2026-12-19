import { check, inRange } from './check'
import type { PlanBuilder } from './PlanBuilder'
import { x32CardInputs } from './x32CardInputs'
import { x32SourceToCard } from './x32SourceToCard'
import { text } from '../../planText/planText'
import type { EngineMapping, HostFxRequest, SlotClaim } from '../types'

/** X32 output sources: 4-19 Bus 1-16. */
const x32BusSource = (bus: number) => 3 + bus

/** An X32 send: a bus reaches the card through an output set; the effect comes back on input channels (their blocks on the card). */
export function x32Send(
  plan: PlanBuilder,
  request: HostFxRequest,
  others: SlotClaim[],
): { engine: EngineMapping; returns: number[] } {
  check(
    request.fxSend === undefined,
    'The X32 feeds its effects from mix buses: give the bus (1-16) instead of fxSend.',
  )
  check(inRange(request.bus, 16), 'A send slot on X32 takes a bus, 1-16.')
  check(
    typeof request.returnTo !== 'object' && request.returnTo !== 'aux',
    'On X32 the effect returns on input channels (returnTo 1-32).',
  )
  const first = request.returnTo as number | undefined
  check(inRange(first, 32), 'A send slot needs returnTo: a channel, 1-32.')
  const returns = request.stereo ? [first, first + 1] : [first]
  check(
    returns.every((c) => c <= 32),
    'A stereo return needs the next channel too: pick 1-31.',
    text('refused.stereoLast', { last: 32 }),
  )

  const usb = x32SourceToCard(
    plan,
    {
      source: x32BusSource(request.bus),
      label: text('label.bus', { n: request.bus }),
    },
    request.usbSend,
    returns,
    others,
  )
  const passthrough = x32CardInputs(plan, returns, others)
  return { engine: { inputs: [usb], outputs: returns, passthrough }, returns }
}
