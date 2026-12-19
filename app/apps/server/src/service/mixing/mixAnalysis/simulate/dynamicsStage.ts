import { dynamicsRendered } from './dynamicsRendered'
import { nothing } from './nothing'
import type { ChainStage, ChannelRead } from './types'

/** X32's compressor runs before the EQ when its position is PRE; X Air's always after it. */
const isActiveAt = (read: ChannelRead, beforeEq: boolean) =>
  (read('dyn/pos') === 'PRE') === beforeEq

/**
 * The compressor at one of its two places (before or after the EQ): its sound where the capture hasn't been
 * through it; a change to one it already went through can't be taken back out of it.
 */
export function dynamicsStage(beforeEq: boolean): ChainStage {
  return {
    name: 'Compressor',
    owns: (path) => path.startsWith('dyn/') && !path.startsWith('dyn/filter'),
    render: (before, after, ahead) => {
      if (ahead) {
        return isActiveAt(after, beforeEq) ? dynamicsRendered(after) : nothing()
      }
      const inPlay = isActiveAt(before, beforeEq) || isActiveAt(after, beforeEq)
      return {
        ops: [],
        notSimulated: inPlay
          ? [
              'Compressor change: the capture is already past the compressor, so its work can not be undone (capture the channel before it).',
            ]
          : [],
      }
    },
  }
}
