import { existsSync } from 'node:fs'

import { hasSound } from './hasSound'
import { readSource } from './readSource'
import type { RepairPlan, ToCheck } from './types'
import { readWavInfo } from '../analysis/readWavInfo'

/**
 * What a recording already brought from AI Mixing needs, from its files here beside AI Mixing's: the tracks that are
 * missing, cut short or empty here, to copy again, and whether AI Mixing recorded any sound at all; null when AI Mixing's
 * folder isn't there to tell (an unplugged disk). Only reads; runs in a helper.
 */
export function findRepairs(
  { id, from, tracks }: ToCheck,
  beforeTrack: () => void,
): RepairPlan | null {
  if (!existsSync(from)) return null
  const theirs = new Map(readSource(from).tracks.map((t) => [t.index, t]))
  const checked = tracks.map(({ index, path }) => {
    beforeTrack()
    const source = theirs.get(index)
    // Its file is gone from AI Mixing: what it held isn't known, so it isn't called silent.
    if (!source) return { isHeard: true, copies: [] }
    const here = readWavInfo(path)
    const isCut = (here?.dataBytes ?? 0) < source.wav.dataBytes
    if (here && !isCut && hasSound(path, here)) {
      return { isHeard: true, copies: [] }
    }
    beforeTrack()
    // Left where it was, it is AI Mixing's own file.
    const isHeard = source.path !== path && hasSound(source.path, source.wav)
    const { wav } = source
    return {
      isHeard,
      copies:
        isCut || isHeard
          ? [{ index, to: path, from: { path: source.path, wav } }]
          : [],
    }
  })
  // Taken out while it was read: what couldn't be read says nothing.
  if (!existsSync(from)) return null
  return {
    id,
    silent: !checked.some((track) => track.isHeard),
    copies: checked.flatMap((track) => track.copies),
  }
}
