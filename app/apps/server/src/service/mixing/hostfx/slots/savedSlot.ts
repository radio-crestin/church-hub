import { MixingInputError } from '../../console/mixingErrors'
import { text } from '../../planText/planText'
import { readSlots } from '../store/readSlots'
import type { HostFxSlot } from '../types'

/** A console's saved slot, or an error that says how to make one. */
export function savedSlot(consoleId: string, slotId: string): HostFxSlot {
  const slot = readSlots(consoleId).find((s) => s.slotId === slotId)
  if (!slot) {
    throw new MixingInputError(
      `No Host FX routing is saved for slot "${slotId}" on this console: apply it first (host_fx_routing_apply).`,
      text('refused.notSaved'),
    )
  }
  return slot
}
