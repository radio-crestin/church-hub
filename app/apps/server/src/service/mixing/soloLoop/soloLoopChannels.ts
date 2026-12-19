import type { SoloLoop } from './types'

/** The loop's channels in order; [] without a loop. */
export function soloLoopChannels(loop: SoloLoop | undefined): number[] {
  return loop ? [...loop.channels].sort((a, b) => a - b) : []
}
