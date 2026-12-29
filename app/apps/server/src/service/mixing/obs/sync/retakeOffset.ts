import { moveAudioOffset } from './moveAudioOffset'
import type { ObsRequester } from '../obsRequester'

/** The nearest other offset: never from 0, whose next one OBS leaves out (setAudioOffset), nor past its limits. */
const beside = (offset: number) =>
  Math.abs(offset) > 1 ? offset - Math.sign(offset) : offset * 2 || 1

/**
 * Makes OBS play an input where its sync offset says, 0 too. When a Media Source's feed starts, or breaks off and
 * comes back, OBS (libobs `source_output_audio_data`) may add the new sound at the end of the old, tens of ms from
 * its place, until the offset changes: so it moves by 1 ms, and back.
 */
export const retakeOffset = (
  obs: ObsRequester,
  inputName: string,
): Promise<void> =>
  moveAudioOffset(obs, inputName, (now) => ({ through: beside(now), to: now }))
