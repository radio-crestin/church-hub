import { PlanBuilder } from './PlanBuilder'
import { pingChannels } from './pingChannels'
import { capitalized, channelLabel, muteAddress } from './stripNames'
import { xairReturnStrip } from './xairReturnStrip'
import { MixingInputError } from '../../console/mixingErrors'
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
    // A USB send at an FX return source may carry its effect, not the USB pair it plays: not timed rather than wrong.
    if (xairFxReturnOf(strip) !== undefined) {
      throw new MixingInputError(
        `The latency ping can't time a slot on ${label} yet: no USB send is known to hear an FX return after its USB switch. Time it on a channel return, or leave the latency unmeasured.`,
      )
    }
    const on = snapshot.values[xairAddress.returnSwitch(strip)] === 'ON'
    const plays = xairPlaysUsb(snapshot, strip)
    if (!on || !plays.includes(back)) {
      throw new MixingInputError(
        !on
          ? `${capitalized(label)} doesn't play its USB return now: re-apply the slot (host_fx_routing_apply) before timing it.`
          : `${capitalized(label)} plays USB ${plays.join('-')}, the slot writes USB ${back}: re-apply the slot (host_fx_routing_apply) before timing it.`,
      )
    }
    plan.want(
      muteAddress(kind, strip),
      'OFF',
      `Ping: ${label} muted so the ping isn't heard`,
    )
    const source = strip <= 16 ? strip - 1 : 16
    plan.want(
      xairAddress.sendSource(usb),
      source,
      `Ping: USB ${usb} carries ${label} (what it plays from USB ${back})`,
      true,
      {
        from: describeSendCarries(
          xairSendOf(snapshot, usb),
          xairNamesOf(snapshot),
        ),
        value: `${capitalized(label)}, input`,
      },
    )
    const tap = xairAddress.sendTap(usb)
    if (tap in snapshot.values)
      plan.want(
        tap,
        'IN',
        `Ping: USB ${usb} taps ${label} after its USB switch`,
      )
    plan.notes.push(
      `USB ${usb} carries what the engine plays on USB ${back} (${label} plays it; tap IN follows the USB return switch).`,
    )
  } else {
    plan.want(
      muteAddress(kind, back),
      'OFF',
      `Ping: ${channelLabel(kind, back)} muted so the ping isn't heard`,
    )
    const sendBlock = blockOf(usb)
    const backBlock = blockOf(back)
    plan.want(
      `/config/routing/CARD/${sendBlock}`,
      `CARD${backBlock}`,
      `Ping: card ${sendBlock} carries the card's own inputs ${backBlock}`,
    )
    plan.notes.push(
      `For the ping the whole card block ${sendBlock} carries card inputs ${backBlock}: the passthrough stops meanwhile` +
        `${slot.engine.passthrough.length ? ` (channels ${compactList(slot.engine.passthrough)} go quiet)` : ''}; any other slot sent on USB ${sendBlock} pauses too.`,
    )
  }
  return { changes: plan.changes, ping, notes: plan.notes }
}
