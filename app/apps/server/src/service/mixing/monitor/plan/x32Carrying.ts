import {
  X32_OUTPUT_SETS,
  x32OutputAddress,
  x32OutputIndexes,
} from '../../hostfx/plan/x32OutputSets'
import { blockChannels } from '../../routing/blockChannels'
import type { RoutingSnapshot } from '../../routing/types'

const CARD_BLOCKS = ['25-32', '17-24', '9-16', '1-8'] as const

/** The X32 card channel carrying output source `source` now (an output patched to it on a block carrying its set). */
export function x32Carrying(
  snapshot: RoutingSnapshot,
  source: number,
): { usb: number; requires: Record<string, string | number> } | null {
  for (const block of CARD_BLOCKS) {
    const cardAddress = `/config/routing/CARD/${block}`
    const set = X32_OUTPUT_SETS.find(
      (s) => s.source === String(snapshot.values[cardAddress]),
    )
    if (!set) continue
    for (const index of x32OutputIndexes(set)) {
      const outputAddress = x32OutputAddress(set, index)
      const now = snapshot.values[outputAddress]
      if (now === undefined || Number(now) !== source) continue
      return {
        usb: (blockChannels(block)[0] as number) + index,
        requires: { [cardAddress]: set.source, [outputAddress]: source },
      }
    }
  }
  return null
}
