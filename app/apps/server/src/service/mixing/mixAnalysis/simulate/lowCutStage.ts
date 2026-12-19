import { lowCutOps } from './lowCutOps'
import { readNumber } from './readNumber'
import { readSwitch } from './readSwitch'
import type { ChainStage } from './types'

/**
 * The low cut. Already in the capture, a higher (or newly switched on) cut is rendered on top of the one there, a
 * close approximation; a lower or removed one can't bring back what the capture already lost.
 */
export const lowCutStage: ChainStage = {
  name: 'Low cut',
  owns: (path) => path.startsWith('preamp/hp'),
  render: (before, after, ahead) => {
    if (ahead) return { ops: lowCutOps(after), notSimulated: [] }
    const raised =
      readSwitch(after, 'preamp/hpon') &&
      (!readSwitch(before, 'preamp/hpon') ||
        readNumber(after, 'preamp/hpf') >= readNumber(before, 'preamp/hpf'))
    return raised
      ? { ops: lowCutOps(after), notSimulated: [] }
      : {
          ops: [],
          notSimulated: [
            'Low cut lowered or switched off: the capture is already past it, so what it cut is not there to put back (capture the channel at its input).',
          ],
        }
  },
}
