import { getDatabase } from '../../../../db'
import { mixingHostFxSlots } from '../../../../db/schema/mixing'
import { emitMixingEvent } from '../../mixingEvents'
import type { HostFxSlot } from '../types'

/** Stores the slot as given, and tells the Mixing pages unless `notify` is false (a plug-in's own state, saved as it changes). */
export function upsertSlot(
  slot: HostFxSlot,
  { notify = true }: { notify?: boolean } = {},
): HostFxSlot {
  const row = {
    name: slot.name,
    label: slot.label,
    kind: slot.kind,
    mixerKind: slot.mixerKind,
    request: JSON.stringify(slot.request),
    requires: JSON.stringify(slot.requires),
    engine: JSON.stringify(slot.engine),
    restore: JSON.stringify(slot.restore),
    notes: JSON.stringify(slot.notes),
    groupId: slot.groupId,
    pingGroupId: slot.pingGroupId,
    chain: JSON.stringify(slot.chain),
    createdAt: new Date(slot.createdAt),
    updatedAt: new Date(slot.updatedAt),
  }
  getDatabase()
    .insert(mixingHostFxSlots)
    .values({ ...row, consoleId: slot.consoleId, slotId: slot.slotId })
    .onConflictDoUpdate({
      target: [mixingHostFxSlots.consoleId, mixingHostFxSlots.slotId],
      set: row,
    })
    .run()
  if (notify) emitMixingEvent({ type: 'hostfx' })
  return slot
}
