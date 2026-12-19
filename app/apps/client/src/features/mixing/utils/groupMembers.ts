import { allStrips } from './allStrips'
import type { MixState, MixStrip } from '../types'

/**
 * The strips in each group, by group number (1-based): the DCAs from each
 * strip's `dcas`, the mute groups from its `muteGroups`.
 */
export function groupMembers(
  mix: MixState,
  groupsOf: (strip: MixStrip) => number[],
): Map<number, MixStrip[]> {
  const members = new Map<number, MixStrip[]>()
  for (const strip of allStrips(mix)) {
    for (const group of groupsOf(strip)) {
      members.set(group, [...(members.get(group) ?? []), strip])
    }
  }
  return members
}
