import { readBroadcast } from '../../broadcast/store/readBroadcast'
import { MixingConflictError } from '../../console/mixingErrors'
import { text } from '../../planText/planText'

/**
 * Why the mix can't be started only to be heard on a device: it is off and its output still leads to OBS or the
 * stream, which would get its sound at once; null: it can.
 */
export function whyNotToHear(): MixingConflictError | null {
  const { config, live } = readBroadcast()
  if (live.enabled || config.output.target === 'none') return null
  return new MixingConflictError(
    `The broadcast mix is off and its output is \`${config.output.target}\`: started, it would be sent there.`,
    text('obsSound.goesOut'),
  )
}
