import { MixingInputError } from '../../console/mixingErrors'
import type { TapPoint } from '../types'

/** How many of CHANNEL_CHAIN's stages a track taken at each point has already been through. */
const THROUGH: Partial<Record<TapPoint, number>> = {
  socket: 1,
  input: 1,
  'pre-eq': 5,
  'post-eq': 6,
  'pre-fader': 7,
  'post-fader': 8,
}

/** The stages a track at `point` has been through; a mix, or a point nobody knows, can't be simulated. */
export function capturedStages(point: TapPoint): number {
  const through = THROUGH[point]
  if (through === undefined) {
    throw new MixingInputError(
      point === 'mix'
        ? "That track is a mix, not one channel: simulate a channel's own track."
        : 'Where on the channel was this track taken? Say it with `point` (socket, input, pre-eq, post-eq, pre-fader, post-fader).',
    )
  }
  return through
}
