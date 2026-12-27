import { existsSync } from 'node:fs'

import { hasSound } from './hasSound'
import { readSource } from './readSource'
import type { RepairPlan, ToCheck } from './types'
import { readWavInfo } from '../analysis/readWavInfo'

/**
 * What a recording already brought from AI Mixing needs, from its files here beside AI Mixing's: the tracks that are
 * missing or shorter here, to copy again, and whether there is any sound in it at all. Only reads; runs in a helper.
 */
export function findRepairs(
  recordings: ToCheck[],
  beforeTrack: () => void,
): RepairPlan[] {
  return recordings.map(({ id, from, tracks }) => {
    beforeTrack()
    const there = existsSync(from) ? readSource(from) : null
    const checked = tracks.map(({ index, path }) => {
      const here = readWavInfo(path)
      const source = there?.tracks.find((track) => track.index === index)
      const isShort = source && (here?.dataBytes ?? 0) < source.wav.dataBytes
      return isShort
        ? { index, path, copy: { path: source.path, wav: source.wav } }
        : { index, path, here }
    })
    const isHeard = checked.some(({ path, here, copy }) => {
      beforeTrack()
      if (copy) return hasSound(copy.path, copy.wav)
      // Its file is gone, here and there: what it held isn't known, so it isn't called silent.
      return here ? hasSound(path, here) : true
    })
    return {
      id,
      silent: !isHeard,
      copies: checked.flatMap(({ index, path, copy }) =>
        copy ? [{ index, to: path, from: copy }] : [],
      ),
    }
  })
}
