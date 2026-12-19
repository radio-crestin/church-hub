import { broadcastSection } from '../../broadcast/virtualSection'
import { saveChain } from '../../hostfx/chain/saveChain'
import type { ChainLog } from '../../hostfx/changes/types'
import { inSlotTurn } from '../../hostfx/locks/inSlotTurn'
import { readSlots } from '../../hostfx/store/readSlots'
import type { ChainEffect } from '../../hostfx/types'
import { activeMixer } from '../activeMixer'

/** What a virtual mixer configuration holds, by section: each saves and puts back its own settings. */
export type VirtualSettings = Record<string, unknown>

export interface VirtualSection {
  key: string
  /** The section's settings now. */
  capture(): unknown
  /** Puts saved settings back, logged as `log` says; resolves to how many things changed. */
  apply(saved: unknown, log: ChainLog): Promise<number>
}

interface SlotChain {
  slotId: string
  chain: ChainEffect[]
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
  // Each slot in its turn, through the engine: a running chain changes smoothed, as a song's recall does.
  apply: async (saved, log) => {
    const consoleId = activeMixer()?.id
    if (!consoleId || !Array.isArray(saved)) return 0
    const chains = new Map(
      (saved as SlotChain[]).map((slot) => [slot.slotId, slot.chain]),
    )
    let changed = 0
    for (const [slotId, chain] of chains) {
      await inSlotTurn(consoleId, slotId, async () => {
        const slot = readSlots(consoleId).find((s) => s.slotId === slotId)
        if (!slot || JSON.stringify(chain) === JSON.stringify(slot.chain)) {
          return
        }
        await saveChain(slot, chain, log)
        changed++
      })
    }
    return changed
  },
}

/** The virtual mixer's sections: Host FX and the broadcast mix (CH-299). */
const SECTIONS: VirtualSection[] = [hostFx, broadcastSection]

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

/** Puts saved settings back, section by section, as one change group (`log`); resolves to how many things changed. */
export async function applyVirtualSettings(
  saved: VirtualSettings,
  log: ChainLog,
): Promise<number> {
  let total = 0
  for (const s of SECTIONS) {
    if (s.key in saved) total += await s.apply(saved[s.key], log)
  }
  return total
}
