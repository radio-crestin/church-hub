import { readBroadcast } from '../../broadcast/store/readBroadcast'
import { MixingConflictError } from '../../console/mixingErrors'
import { playingMixerId } from '../../mixers/virtual/playingMixerId'
import { text } from '../../planText/planText'

/**
 * Why virtual mixer `mixerId` can't be started only to be heard on a device: it is off, and its output leads to OBS
 * or the stream, or it would take over from another that plays; null: it can.
 */
export function whyNotToHear(mixerId: string): MixingConflictError | null {
  const { config, live } = readBroadcast(mixerId)
  if (live.enabled) return null
  const { target } = config.output
  if (target !== 'none') {
    return new MixingConflictError(
      `The virtual mixer is off and its output is \`${target}\`: started, it would be sent there.`,
      text('obsSound.goesOut'),
    )
  }
  const playing = playingMixerId()
  if (playing !== mixerId && readBroadcast(playing).live.enabled) {
    return new MixingConflictError(
      'Another virtual mixer plays now, and one plays at a time: this one would take its place.',
      text('obsSound.anotherPlays'),
    )
  }
  return null
}
