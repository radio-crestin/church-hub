import { readSlots } from '../../hostfx/store/readSlots'
import { upsertSlot } from '../../hostfx/store/upsertSlot'
import { emitMixingEvent } from '../../mixingEvents'
import { activeMixer } from '../activeMixer'

/** What a virtual mixer configuration holds, by section: each saves and puts back its own settings. */
export type VirtualSettings = Record<string, unknown>

interface VirtualSection {
  key: string
  /** The section's settings now. */
  capture(): unknown
  /** Puts saved settings back; returns how many things changed. */
  apply(saved: unknown): number
}

interface SlotChain {
  slotId: string
  chain: unknown[]
}

/** Host FX: the effects chain of each of the connected console's slots (the slots' routing stays the console's). */
const hostFx: VirtualSection = {
  key: 'hostFx',
  capture: (): SlotChain[] => {
    const consoleId = activeMixer()?.id
    return consoleId
      ? readSlots(consoleId).map(({ slotId, chain }) => ({ slotId, chain }))
      : []
  },
  apply: (saved) => {
    const consoleId = activeMixer()?.id
    if (!consoleId || !Array.isArray(saved)) return 0
    const chains = new Map(
      (saved as SlotChain[]).map((slot) => [slot.slotId, slot.chain]),
    )
    let changed = 0
    for (const slot of readSlots(consoleId)) {
      const chain = chains.get(slot.slotId)
      if (!chain || JSON.stringify(chain) === JSON.stringify(slot.chain)) {
        continue
      }
      upsertSlot({ ...slot, chain, updatedAt: Date.now() })
      changed++
    }
    if (changed > 0) emitMixingEvent({ type: 'hostfx' })
    return changed
  },
}

/** The virtual mixer's sections; the broadcast mix (CH-299) adds its own here. */
const SECTIONS: VirtualSection[] = [hostFx]

/** The virtual mixer's settings now, by section. */
export function captureVirtualSettings(): VirtualSettings {
  return Object.fromEntries(SECTIONS.map((s) => [s.key, s.capture()]))
}

/** The sections whose settings now differ from saved ones: what applying them would change. */
export function diffVirtualSettings(saved: VirtualSettings): string[] {
  const now = captureVirtualSettings()
  return SECTIONS.filter(
    (s) =>
      s.key in saved &&
      JSON.stringify(saved[s.key]) !== JSON.stringify(now[s.key]),
  ).map((s) => s.key)
}

/** Puts saved settings back; returns how many things changed. */
export function applyVirtualSettings(saved: VirtualSettings): number {
  return SECTIONS.reduce(
    (total, s) => total + (s.key in saved ? s.apply(saved[s.key]) : 0),
    0,
  )
}
