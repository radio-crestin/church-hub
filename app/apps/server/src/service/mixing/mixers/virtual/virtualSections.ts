import { broadcastSection } from '../../broadcast/virtualSection'
import { saveChain } from '../../hostfx/chain/saveChain'
import type { ChainLog } from '../../hostfx/changes/types'
import { inSlotTurn } from '../../hostfx/locks/inSlotTurn'
import { readSlots } from '../../hostfx/store/readSlots'
import type { ChainEffect } from '../../hostfx/types'
import { activeMixer } from '../activeMixer'
import { VIRTUAL_MIXER_ID } from '../types'

/** What a virtual mixer configuration holds, by section: each saves and puts back its own settings. */
export type VirtualSettings = Record<string, unknown>

export interface VirtualSection {
  key: string
  /** Mixer `mixerId`'s settings of this section now. */
  capture(mixerId: string): unknown
  /** Puts saved settings back on it, logged as `log` says; resolves to how many things changed. */
  apply(mixerId: string, saved: unknown, log: ChainLog): Promise<number>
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
  apply: async (_mixerId, saved, log) => {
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

/** A virtual mixer's sections: its mix (CH-299), and on the ready-made one the console's Host FX, which is logged there. */
const sectionsOf = (mixerId: string): VirtualSection[] =>
  mixerId === VIRTUAL_MIXER_ID ? [hostFx, broadcastSection] : [broadcastSection]

/** A virtual mixer's settings now, by section. */
export function captureVirtualSettings(mixerId: string): VirtualSettings {
  return Object.fromEntries(
    sectionsOf(mixerId).map((s) => [s.key, s.capture(mixerId)]),
  )
}

/** The sections whose settings now differ from saved ones: what applying them would change. */
export function diffVirtualSettings(
  mixerId: string,
  saved: VirtualSettings,
): string[] {
  const now = captureVirtualSettings(mixerId)
  return Object.keys(now).filter(
    (key) =>
      key in saved && JSON.stringify(saved[key]) !== JSON.stringify(now[key]),
  )
}

/** Puts saved settings back, section by section, as one change group (`log`); resolves to how many things changed. */
export async function applyVirtualSettings(
  mixerId: string,
  saved: VirtualSettings,
  log: ChainLog,
): Promise<number> {
  let total = 0
  for (const s of sectionsOf(mixerId)) {
    if (s.key in saved) total += await s.apply(mixerId, saved[s.key], log)
  }
  return total
}
