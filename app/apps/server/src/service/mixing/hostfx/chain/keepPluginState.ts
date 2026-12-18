import { getActiveConsole } from '../../tools/getActiveConsole'
import { readSlots } from '../store/readSlots'
import { upsertSlot } from '../store/upsertSlot'

/** Saves an installed plug-in's newest state (`fx.pluginState`) with its slot, so the chain comes back as it was. */
export function keepPluginState(
  slotId: string,
  effectId: string,
  state: unknown,
): void {
  const consoleId = getActiveConsole().console?.id
  if (!consoleId) return
  const slot = readSlots(consoleId).find((s) => s.slotId === slotId)
  if (!slot?.chain.some((e) => e.id === effectId)) return
  const chain = slot.chain.map((e) => (e.id === effectId ? { ...e, state } : e))
  upsertSlot({ ...slot, chain, updatedAt: Date.now() }, { notify: false })
}
