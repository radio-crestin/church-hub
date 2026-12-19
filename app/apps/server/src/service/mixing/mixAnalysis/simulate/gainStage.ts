import { readNumber } from './readNumber'
import type { ChainStage } from './types'

/**
 * A stage that is a gain in dB at `path`. `whole`: on a signal not yet through it, all of it (the trim); otherwise
 * only its change (new minus now), wherever the capture was taken (the preamp, before every point; the fader, so
 * the after keeps the capture's level unless the fader moves).
 */
export function gainStage(
  name: string,
  path: string,
  whole: boolean,
): ChainStage {
  return {
    name,
    owns: (p) => p === path,
    render: (before, after, ahead) => {
      const db =
        readNumber(after, path) -
        (ahead && whole ? 0 : readNumber(before, path))
      return {
        ops: Math.abs(db) >= 0.05 ? [{ kind: 'gain', db }] : [],
        notSimulated: [],
      }
    },
  }
}
