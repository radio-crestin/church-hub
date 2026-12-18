import { CARD_ROUTING_BLOCKS } from '@church-hub/mixer-osc'

import { blockOf } from './blockOf'
import { describeSendCarries } from './describeSendCarries'
import { RECORD_TAPS } from './recordTaps'
import type { RecordSource, RoutingChange, RoutingSnapshot } from './types'
import { USB_CHANNELS } from './usbChannels'
import { x32InputSet } from './x32InputSet'
import { xairAddress } from './xairAddresses'
import { xairNamesOf } from './xairNamesOf'
import { xairPatchOf } from './xairPatchOf'
import { xairSendCarries } from './xairSendCarries'
import { type PlanText, text } from '../planText/planText'
import { rawText } from '../planText/rawText'

/**
 * The changes that put each input on its own USB channel, before any processing. X Air: USB 1-16 ← Ch 1-16 and
 * 17-18 ← the aux return L/R at tap IN, or with `source` "sockets" In 1-16 and Aux in L/R at tap AIN. X32 (and the
 * practice mixer): card block N ← whatever feeds input block N. Empty when the console is set up that way already.
 * `reserved`: addresses to leave alone. `inputs`: the channels (or sockets) to put on USB 1, 2, … instead, the other
 * sends left as they are; X32 by whole blocks of 8.
 */
export function planMultitrackSends(
  snapshot: RoutingSnapshot,
  reserved: ReadonlySet<string>,
  inputs?: number[],
  source: RecordSource = 'channels',
): RoutingChange[] {
  const changes: RoutingChange[] = []
  const want = (address: string, value: string | number, purpose: PlanText) => {
    if (reserved.has(address)) return
    const from = snapshot.values[address]
    if (from !== undefined && String(from) === String(value)) return
    changes.push({
      address,
      value,
      ...(from !== undefined && { from }),
      purpose,
    })
  }
  if (snapshot.kind === 'xair') {
    const patch = xairPatchOf(snapshot)
    const names = xairNamesOf(snapshot)
    const tap = RECORD_TAPS[source]
    const sends =
      inputs ?? Array.from({ length: USB_CHANNELS.xair }, (_, i) => i + 1)
    sends.forEach((input, i) => {
      const usb = i + 1
      // channels: 0-15 Ch 1-16, 16-17 the aux return; sockets: 0-15 In 1-16, 16-17 Aux in L/R
      const src = input - 1
      const tapAddress = xairAddress.sendTap(usb)
      const hasTap = tapAddress in snapshot.values
      const what = rawText(
        describeSendCarries(
          xairSendCarries(src, hasTap ? tap : undefined, patch, snapshot),
          names,
        ),
      )
      want(
        xairAddress.sendSource(usb),
        src,
        text('purpose.usbCarries', { usb, what }),
      )
      if (hasTap) {
        want(
          tapAddress,
          tap,
          text(
            source === 'channels'
              ? 'purpose.usbTapsInput'
              : 'purpose.usbTapsSocket',
            { usb, what },
          ),
        )
      }
    })
    return changes
  }
  const set = x32InputSet(snapshot)
  const inputBlocks = inputs
    ? [...new Set(inputs.map(blockOf))]
    : [...CARD_ROUTING_BLOCKS]
  inputBlocks.forEach((inputBlock, i) => {
    const card = CARD_ROUTING_BLOCKS[i] as string
    const feeding = String(
      snapshot.values[`/config/routing/${set}/${inputBlock}`] ??
        `AN${inputBlock}`,
    )
    // A block already playing from the card has nothing to record: record the local inputs.
    const from = feeding.startsWith('CARD') ? `AN${inputBlock}` : feeding
    want(
      `/config/routing/CARD/${card}`,
      from,
      text('purpose.cardCarriesInputs', {
        block: card,
        from,
        inputs: inputBlock,
      }),
    )
  })
  return changes
}
