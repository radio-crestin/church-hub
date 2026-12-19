import type { Draft } from './draft'
import type { ChannelPlan } from '../types'

/**
 * Odd/even pairs of channels no input lands on and nothing else uses, from
 * the top (the last block of 8 is the least likely to hold inputs). A channel
 * an input leaves stays out too: a re-patch blanks it.
 */
export function freeChannelPairs(
  draft: Draft,
  channels: ChannelPlan[],
): number[] {
  const used = new Set([
    ...channels.flatMap((c) => [c.channel, c.fromChannel]),
    ...draft.occupied.keys(),
    ...(draft.now?.held ?? []).map((h) => h.channel),
  ])
  const pairs: number[] = []
  for (let ch = draft.limits.channels - 1; ch >= 1; ch -= 2)
    if (!used.has(ch) && !used.has(ch + 1)) pairs.push(ch)
  return pairs
}
