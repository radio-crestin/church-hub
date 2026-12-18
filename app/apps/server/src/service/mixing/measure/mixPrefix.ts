import { MixingInputError } from '../console/mixingErrors'
import type { OutputFamily } from '../rooms/outputs/types'
import type { MixerOutputRef } from '../rooms/types'

const pad2 = (n: number) => String(n).padStart(2, '0')

/** The mix whose EQ and fader shape a speaker: its bus, matrix, or the (shared, stereo) main. */
export function mixPrefix(
  family: OutputFamily,
  output: Pick<MixerOutputRef, 'kind' | 'number'>,
): string {
  const n = output.number ?? 0
  switch (output.kind) {
    case 'bus':
      return family === 'x32' ? `/bus/${pad2(n)}` : `/bus/${n}`
    case 'matrix':
      if (family !== 'x32') {
        throw new MixingInputError('X Air mixers have no matrices')
      }
      return `/mtx/${pad2(n)}`
    case 'main-l':
    case 'main-r':
    case 'main-lr':
      return family === 'x32' ? '/main/st' : '/lr'
    case 'main-c':
      if (family !== 'x32') {
        throw new MixingInputError('X Air mixers have no centre/mono main')
      }
      return '/main/m'
    default:
      throw new MixingInputError(
        `No console mix for a speaker fed by "${output.kind}": give it a bus, matrix or main (room_set_speaker)`,
      )
  }
}
