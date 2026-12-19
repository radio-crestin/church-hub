import { PlanBuilder } from './PlanBuilder'
import { pingChannels } from './pingChannels'
import { muteAddress } from './stripNames'
import { xairReturnStrip } from './xairReturnStrip'
import { MixingInputError } from '../../console/mixingErrors'
import { text } from '../../planText/planText'
import { rawText } from '../../planText/rawText'
import { stripText } from '../../planText/stripText'
import { blockOf } from '../../routing/blockOf'
import { compactList } from '../../routing/compactList'
import { describeSendCarries } from '../../routing/describeSendCarries'
import type { RoutingSnapshot } from '../../routing/types'
import { xairAddress } from '../../routing/xairAddresses'
import { xairFxReturnOf } from '../../routing/xairFxReturnOf'
import { xairNamesOf } from '../../routing/xairNamesOf'
import { xairPlaysUsb } from '../../routing/xairPlaysUsb'
import { xairSendOf } from '../../routing/xairSendOf'
import { xairStripLabel } from '../../routing/xairStripLabel'
import type { EngineMapping, HostFxRequest, PingPlan } from '../types'

/**
 * The temporary change that loops a slot's USB return straight back into its
 * USB send, so the engine can time the round trip; the return channel is
 * muted meanwhile, so nobody hears the ping.
 * X Air: the slot's USB send taps the return channel after its USB switch
 * (tap IN). Refused when the channel doesn't play the slot's USB return now
 * (moved since it was applied): it would time whatever else comes back.
 * X32: the slot's card block carries the card's own inputs for the ping.
 */
export function planPingRouting(
  snapshot: RoutingSnapshot,
  slot: { engine: EngineMapping; request: HostFxRequest },
): PingPlan {
  const plan = new PlanBuilder(snapshot)
  const kind = snapshot.kind
  const ping = pingChannels(kind, slot.engine)
  const usb = slot.engine.inputs[0] as number
  const back = ping.engineWrites
  if (kind === 'xair') {
    const strip = xairReturnStrip(slot)
    const label = xairStripLabel(strip)
    const Label = label.charAt(0).toUpperCase() + label.slice(1)
    const what = stripText(kind, strip)
    // A USB send at an FX return source may carry its effect, not the USB pair it plays: not timed rather than wrong.
    if (xairFxReturnOf(strip) !== undefined) {
      throw new MixingInputError(
        `The latency ping can't time a slot on ${label} yet: no USB send is known to hear an FX return after its USB switch. Time it on a channel return, or leave the latency unmeasured.`,
        text('refused.pingFxReturn', { what }),
      )
    }
    const on = snapshot.values[xairAddress.returnSwitch(strip)] === 'ON'
    const plays = xairPlaysUsb(snapshot, strip)
    if (!on || !plays.includes(back)) {
      throw new MixingInputError(
        !on
          ? `${Label} doesn't play its USB return now: re-apply the slot (host_fx_routing_apply) before timing it.`
          : `${Label} plays USB ${plays.join('-')}, the slot writes USB ${back}: re-apply the slot (host_fx_routing_apply) before timing it.`,
        text(on ? 'refused.pingPlaysOther' : 'refused.pingReturnOff', {
          what,
        }),
      )
    }
    plan.want(
      muteAddress(kind, strip),
      'OFF',
      text('purpose.pingMuted', { what }),
    )
    const source = strip <= 16 ? strip - 1 : 16
    plan.want(
      xairAddress.sendSource(usb),
      source,
      text('purpose.pingCarries', { usb, what, back }),
      true,
      {
        from: rawText(
          describeSendCarries(xairSendOf(snapshot, usb), xairNamesOf(snapshot)),
        ),
        value: text('value.stripInput', { what }),
      },
    )
    const tap = xairAddress.sendTap(usb)
    if (tap in snapshot.values)
      plan.want(tap, 'IN', text('purpose.pingTap', { usb, what }))
    plan.notes.push(text('note.pingXair', { usb, back, what }))
  } else {
    plan.want(
      muteAddress(kind, back),
      'OFF',
      text('purpose.pingMuted', { what: stripText(kind, back) }),
    )
    const sendBlock = blockOf(usb)
    const backBlock = blockOf(back)
    plan.want(
      `/config/routing/CARD/${sendBlock}`,
      `CARD${backBlock}`,
      text('purpose.pingCard', { block: sendBlock, back: backBlock }),
    )
    plan.notes.push(
      slot.engine.passthrough.length
        ? text('note.pingCardQuiet', {
            block: sendBlock,
            back: backBlock,
            list: compactList(slot.engine.passthrough),
          })
        : text('note.pingCard', { block: sendBlock, back: backBlock }),
    )
  }
  return { changes: plan.changes, ping, notes: plan.notes }
}
