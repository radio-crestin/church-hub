import { isKeyed } from './isKeyed'
import { nothing } from './nothing'
import { readNumber } from './readNumber'
import { readSwitch } from './readSwitch'
import type { ChannelRead, Rendered } from './types'

/** X32 and X Air name the knee 0-5: taken as 0-10 dB. */
const KNEE_DB_PER_STEP = 2

/**
 * The channel's compressor as `read` sets it (peak detection, its threshold, ratio, knee, makeup and times); an
 * expander, a key from another channel and a parallel mix under 100 % are said, not rendered.
 */
export function dynamicsRendered(read: ChannelRead): Rendered {
  if (!readSwitch(read, 'dyn/on')) return nothing()
  if (read('dyn/mode') === 'EXP' || isKeyed(read, 'dyn')) {
    return {
      ops: [],
      notSimulated: [
        'Dynamics: an expander, or keyed from another channel; left out.',
      ],
    }
  }
  const mix = readNumber(read, 'dyn/mix', 100)
  return {
    ops: [
      {
        kind: 'compressor',
        thresholdDb: readNumber(read, 'dyn/thr'),
        ratio: readNumber(read, 'dyn/ratio', 1),
        attackMs: readNumber(read, 'dyn/attack', 10),
        releaseMs: readNumber(read, 'dyn/release', 100),
        kneeDb: readNumber(read, 'dyn/knee') * KNEE_DB_PER_STEP,
        makeupDb: readNumber(read, 'dyn/mgain'),
      },
    ],
    notSimulated:
      mix < 100
        ? [`Compressor mix ${mix} %: rendered at 100 % (no parallel blend).`]
        : [],
  }
}
