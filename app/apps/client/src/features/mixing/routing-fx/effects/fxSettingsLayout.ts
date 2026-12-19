import type { MixParamInfo } from '../../types'

/** A graphic EQ side: its bands, and its output level (`Lvl`, `LvlA`). */
export interface EqSide {
  /** "A", "B" on a dual EQ; empty on a stereo one. */
  side: string
  bands: MixParamInfo[]
  level: MixParamInfo | undefined
}

/**
 * A graphic EQ's parameters as its sides: the bands up to each level
 * parameter, then that level ("Lvl" on a stereo EQ, "LvlA" and "LvlB" on a
 * dual one).
 */
export function eqSides(params: MixParamInfo[]): EqSide[] {
  const sides: EqSide[] = []
  let bands: MixParamInfo[] = []
  for (const info of params) {
    const level = /^Lvl(\w?)$/.exec(info.description)
    if (!level) {
      bands.push(info)
      continue
    }
    sides.push({ side: level[1] ?? '', bands, level: info })
    bands = []
  }
  if (bands.length) sides.push({ side: '', bands, level: undefined })
  return sides
}
