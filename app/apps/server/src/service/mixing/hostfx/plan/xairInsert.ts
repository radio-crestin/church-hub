import { pad2 } from '@church-hub/mixer-osc'

import { check, inRange } from './check'
import { choiceNeeded } from './choiceNeeded'
import { claimedXairSends } from './claimedXairSends'
import type { PlanBuilder } from './PlanBuilder'
import { xairReturnRoute } from './xairReturnRoute'
import type { XairRouted } from './xairRouted'
import { xairSendSource } from './xairSendSource'
import { text } from '../../planText/planText'
import { pickUsbSend } from '../../routing/pickUsbSend'
import { xairAddress } from '../../routing/xairAddresses'
import { xairPatchOf } from '../../routing/xairPatchOf'
import type { HostFxRequest, PlanContext } from '../types'

/**
 * An X Air insert: the channel's own socket goes out a free USB send at AIN
 * (before the USB switch, so the effect never hears itself), and the channel
 * plays its USB return: the effect, before its EQ, dynamics and fader.
 */
export function xairInsert(
  plan: PlanBuilder,
  request: HostFxRequest,
  context: PlanContext,
): XairRouted {
  const channel = request.channel
  check(inRange(channel, 16), 'On X Air an insert goes on channel 1-16.')
  check(
    request.usbSend === undefined || inRange(request.usbSend, 18),
    'X Air USB sends are 1-18.',
  )
  const snapshot = plan.snapshot
  const patch = xairPatchOf(snapshot)
  let socket = patch.get(channel)
  if (socket === undefined) {
    const known = [...patch.values()].some((index) => index !== undefined)
    check(
      !known,
      `The console did not say which input Ch ${channel} takes (/ch/${pad2(channel)}/config/insrc): read it again or patch it in X Air Edit.`,
      text('refused.insertPatchUnknown', { channel }),
    )
    socket = channel - 1
    plan.warnings.push(text('warning.insertPatchGuessed', { channel }))
  }
  check(
    socket <= 15,
    `Ch ${channel} takes ${socket <= 17 ? 'the aux in' : 'no input'}: an insert needs a channel on an analog input (In 1-16).`,
    text('refused.insertNotAnalog', { channel }),
  )
  const input = socket + 1

  const pick = pickUsbSend(snapshot, {
    wants: (carries) => carries.kind === 'socket' && carries.input === input,
    usbSend: request.usbSend,
    links: context.links,
    levels: context.levels,
    claimed: claimedXairSends(context),
    use: text('label.theSlot'),
  })
  if (pick.usb === undefined)
    return choiceNeeded(plan, pick.needsChoice ?? [], [])
  const usb = pick.usb
  plan.notes.push(...pick.notes)
  plan.warnings.push(...pick.warnings)
  xairSendSource(
    plan,
    usb,
    socket,
    'AIN',
    text('purpose.insertSend', { usb, input, channel }),
  )
  const tap = xairAddress.sendTap(usb)
  if (tap in snapshot.values) {
    plan.want(tap, 'AIN', text('purpose.insertTap', { usb, input, channel }))
  }

  const route = xairReturnRoute(
    plan,
    channel,
    text('label.effectInsteadOfInput'),
  )
  plan.notes.push(text('note.xairInsert', { usb, input, channel }))
  return {
    engine: { inputs: [usb], outputs: route.plays, passthrough: [] },
    returns: [],
    occupied: route.occupied,
  }
}
