import { MixingInputError } from '../../console/mixingErrors'
import { readMixValues } from '../../console/readMixValues'
import { stripLabel } from '../stripLabel'

/** A master this far down (dB) still plays the sweep, only quieter. */
const MASTER_LOW_DB = -20

/**
 * Whether the test signal can reach the speaker through its mix's master:
 * muted or at -∞ is refused (the measurement never raises a speaker feed
 * itself); far down is a warning (a low signal-to-noise ratio).
 */
export async function checkOutputMaster(prefix: string): Promise<string[]> {
  const label = stripLabel(prefix)
  const [on, fader] = await readMixValues(
    ['mix/on', 'mix/fader'].map((tail) => ({
      target: { kind: 'console' as const },
      param: `${prefix}/${tail}`,
    })),
  )
  if (on === false) {
    throw new MixingInputError(
      `${label} is muted: the test signal can't reach the speaker. Unmute it yourself (the measurement never raises a speaker feed), then measure.`,
    )
  }
  if (Number(fader) <= -90) {
    throw new MixingInputError(
      `${label}'s fader is at -∞: the test signal can't reach the speaker. Bring it up to a safe level yourself, then measure.`,
    )
  }
  return Number(fader) < MASTER_LOW_DB
    ? [
        `${label}'s fader is at ${fader} dB: the speaker gets the sweep that much lower, so expect a low signal-to-noise ratio.`,
      ]
    : []
}
