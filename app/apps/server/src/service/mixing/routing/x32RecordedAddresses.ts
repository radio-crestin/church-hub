import { blockChannels } from './blockChannels'
import { blockOf } from './blockOf'
import type { RoutingSnapshot } from './types'
import { X32_OUTPUT_SETS, x32OutputAddress } from '../hostfx/plan/x32OutputSets'

/**
 * What an X32 recording on these USB sends depends on: each card block's source and, for a block carrying an output
 * set (P16, XLR, aux), the patch of each recorded output, so nothing repatches a track while it records.
 */
export function x32RecordedAddresses(
  sends: number[],
  snapshot: RoutingSnapshot,
): string[] {
  const addresses = new Set<string>()
  for (const usb of sends) {
    const block = blockOf(usb)
    const card = `/config/routing/CARD/${block}`
    addresses.add(card)
    const set = X32_OUTPUT_SETS.find(
      (s) => s.source === String(snapshot.values[card]),
    )
    const index = usb - (blockChannels(block)[0] as number)
    if (set && index < set.count) addresses.add(x32OutputAddress(set, index))
  }
  return [...addresses]
}
