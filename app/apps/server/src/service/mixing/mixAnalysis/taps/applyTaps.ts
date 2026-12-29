import { planX32Taps } from './planX32Taps'
import { setListeningRouting } from './setListeningRouting'
import { tapClaims } from './tapClaims'
import { x32TapAddresses } from './x32TapAddresses'
import { X32_TAP_OF } from './x32TapOf'
import type { PlanText } from '../../planText/planText'
import { channelNamesNow } from '../../recordings/recorder/channelNamesNow'
import type { MixWriter } from '../../tools/types'
import { channelLabel } from '../channelLabel'
import type { TapAt, UsbSend } from '../types'

export interface AppliedTaps {
  /** The USB sends carrying the channels at the tap, in the order asked. */
  sends: UsbSend[]
  /** What someone in the room could hear change (a borrowed output, an output's tap moved). */
  warnings: PlanText[]
}

/** Sets the console's routing for a capture at a tap point (setListeningRouting); restoreTaps puts it back. */
export async function applyTaps(
  consoleId: string,
  channels: number[],
  at: TapAt,
  writer: MixWriter,
): Promise<AppliedTaps> {
  const names = channelNamesNow()
  const plan = await setListeningRouting({
    consoleId,
    label: `Capture of ${channels.map((c) => channelLabel(c, names)).join(', ')} at ${at}`,
    extra: x32TapAddresses(),
    plan: (snapshot) =>
      planX32Taps(snapshot, channels, at, tapClaims(consoleId, snapshot)),
    writer,
  })
  return {
    sends: channels.map((channel, i) => ({
      usb: plan.usbChannels[i] as number,
      label: channelLabel(channel, names),
      channel,
      point: at,
      tap: X32_TAP_OF[at],
    })),
    warnings: plan.warnings,
  }
}
