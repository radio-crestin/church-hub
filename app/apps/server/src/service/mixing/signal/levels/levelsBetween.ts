import { floorBefore, levelStats, type Reading } from './levelStats'
import type { ChannelLevels } from './types'

/**
 * Each channel's gated levels over [fromMs, toMs), its noise floor read from what came before `fromMs` (the
 * pre-roll): what tells "nothing of its own" from "only bleed".
 */
export function levelsBetween(
  readings: Map<number, Reading[]>,
  fromMs: number,
  toMs: number,
): ChannelLevels[] {
  return [...readings.entries()]
    .map(([channel, series]) => {
      const inWindow = series
        .filter((r) => r.atMs >= fromMs && r.atMs < toMs)
        .map((r) => r.db)
      const stats = levelStats(
        inWindow.length ? inWindow : [-90],
        floorBefore(series, fromMs),
      )
      return { channel, ...stats }
    })
    .sort((a, b) => a.channel - b.channel)
}
