import { diffLines } from './diffLines'
import { getScene } from './getScene'
import { readConsoleScene } from './readConsoleScene'
import type { MixDiffEntry } from './types'
import { MixingInputError } from '../console/mixingErrors'

/**
 * What differs from snapshot or backup `id` to `against`: another one, or
 * what the console holds now ('now'). Throws MixingNotConnectedError for
 * 'now' with no console, MixingInputError for scenes of two console families.
 */
export async function diffScene(
  id: number,
  against: number | 'now',
): Promise<MixDiffEntry[]> {
  const from = getScene(id)
  const to = against === 'now' ? await readConsoleScene() : getScene(against)
  if (to.family !== from.family) {
    throw new MixingInputError('These scenes are from different consoles')
  }
  return diffLines(from.lines, to.lines, from.family)
}
