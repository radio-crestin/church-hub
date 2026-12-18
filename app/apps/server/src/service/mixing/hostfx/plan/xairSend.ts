import { check, inRange } from './check'
import { choiceNeeded } from './choiceNeeded'
import { claimedXairSends } from './claimedXairSends'
import { compactChannels } from './compactChannels'
import { fxReturnTakeover } from './fxReturnTakeover'
import { fxReturnTarget } from './fxReturnTarget'
import type { PlanBuilder } from './PlanBuilder'
import { pickReturnPair } from './pickReturnPair'
import { xairFxReturnStrip } from './xairFxReturnStrip'
import { xairReturnRoute } from './xairReturnRoute'
import type { XairRouted } from './xairRouted'
import { xairSendSource } from './xairSendSource'
import { pickUsbSend } from '../../routing/pickUsbSend'
import { xairAddress } from '../../routing/xairAddresses'
import type { HostFxRequest, PlanContext } from '../types'

/** X Air USB send sources: 26-31 Bus 1-6, 32-35 FX send 1-4. */
const xairBusSource = (bus: number) => 25 + bus
const xairFxSendSource = (send: number) => 31 + send

/**
 * An X Air send slot: a bus (or FX send) out a free USB send, post-fader;
 * the effect back on a channel (its own USB return number), the aux return
 * (USB 17-18) or an FX return (a free aligned pair).
 */
export function xairSend(
  plan: PlanBuilder,
  request: HostFxRequest,
  context: PlanContext,
): XairRouted {
  check(
    (request.bus === undefined) !== (request.fxSend === undefined),
    'A send slot takes a bus or an fxSend (one of them).',
  )
  check(
    request.bus === undefined || inRange(request.bus, 6),
    'X Air buses are 1-6.',
  )
  check(
    request.fxSend === undefined || inRange(request.fxSend, 4),
    'X Air FX sends are 1-4.',
  )
  const source =
    request.bus !== undefined
      ? xairBusSource(request.bus)
      : xairFxSendSource(request.fxSend as number)
  const sourceLabel =
    request.bus !== undefined
      ? `Bus ${request.bus}`
      : `FX send ${request.fxSend}`

  check(
    request.returnTo !== undefined,
    'A send slot needs returnTo: a channel (1-16), "aux" or an FX return ({ kind: "fxreturn", number: 1-4 }).',
  )
  const fxReturn = fxReturnTarget(request)
  if (typeof request.returnTo === 'object')
    check(inRange(fxReturn, 4), 'X Air FX returns are 1-4.')
  check(
    request.usbReturn === undefined || fxReturn !== undefined,
    'usbReturn picks the USB pair of an FX return: give returnTo an FX return.',
  )
  const returnChannel =
    typeof request.returnTo === 'number' ? request.returnTo : 0
  const returns =
    fxReturn !== undefined
      ? [xairFxReturnStrip(fxReturn)]
      : request.returnTo === 'aux'
        ? [17, 18]
        : [returnChannel]
  if (fxReturn === undefined && request.returnTo !== 'aux') {
    check(
      inRange(returnChannel, 16),
      'On X Air the effect returns on channel 1-16, "aux" or an FX return.',
    )
    if (request.stereo) {
      check(
        returnChannel < 16,
        'A stereo return needs the next channel too: pick 1-15.',
      )
      returns.push(returnChannel + 1)
    }
  }
  check(
    request.usbSend === undefined || inRange(request.usbSend, 18),
    'X Air USB sends are 1-18.',
  )
  // An FX return plays an aligned pair: chosen first, so nothing is routed when none is free.
  const strip = returns[0] as number
  const pair =
    fxReturn !== undefined
      ? pickReturnPair(plan, strip, context, request.usbReturn)
      : undefined
  if (pair && pair.usb === undefined) {
    plan.warnings.push(
      `No free USB pair for FX return ${fxReturn}: every one is played by a strip or written by another slot. Ask which to take (${pair.candidates.map((c) => `USB ${c.usb}-${c.usb + 1}: ${c.carries}`).join('; ')}), then plan again with usbReturn.`,
    )
    return {
      engine: { inputs: [], outputs: [], passthrough: [] },
      returns,
      occupied: [],
      needsReturnChoice: pair.candidates,
    }
  }

  const pick = pickUsbSend(plan.snapshot, {
    wants: (carries) => carries.kind === 'mix' && carries.src === source,
    usbSend: request.usbSend,
    links: context.links,
    levels: context.levels,
    claimed: claimedXairSends(context),
    use: 'the slot',
  })
  if (pick.usb === undefined)
    return choiceNeeded(plan, pick.needsChoice ?? [], returns)
  const usb = pick.usb
  plan.notes.push(...pick.notes)
  plan.warnings.push(...pick.warnings)
  xairSendSource(
    plan,
    usb,
    source,
    'POST',
    `USB ${usb} carries ${sourceLabel} to the host effect`,
  )
  const tap = xairAddress.sendTap(usb)
  if (tap in plan.snapshot.values) {
    plan.want(
      tap,
      'POST',
      `USB ${usb} taps ${sourceLabel} post-fader (its master sets the send level)`,
    )
  }

  if (fxReturn !== undefined) {
    const route = xairReturnRoute(plan, strip, 'the effect', pair?.usb)
    const takeover = fxReturnTakeover(plan, fxReturn, route.plays, request)
    return {
      engine: { inputs: [usb], outputs: route.plays, passthrough: [] },
      returns,
      occupied: [...route.occupied, ...takeover.occupied],
      loops: takeover.loops,
    }
  }
  const outputs: number[] = []
  const occupied: string[] = []
  for (const channel of request.returnTo === 'aux' ? [17] : returns) {
    const route = xairReturnRoute(plan, channel, 'the effect')
    outputs.push(...route.plays)
    occupied.push(...route.occupied)
  }
  if (request.returnTo !== 'aux') {
    const many = returns.length > 1
    plan.notes.push(
      `${compactChannels(returns)} ${many ? 'stop' : 'stops'} hearing ${many ? 'their inputs' : 'its input'}: ${many ? 'they mix' : 'it mixes'} the effect like an FX return.`,
    )
  }
  return {
    engine: { inputs: [usb], outputs, passthrough: [] },
    returns,
    occupied,
  }
}
