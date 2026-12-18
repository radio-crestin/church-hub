import { describeSlots } from './describeSlots'

/** One slot as host_fx_slots shows it. */
export async function describeSlot(slotId: string) {
  return (await describeSlots()).slots.find((s) => s.slotId === slotId)
}
