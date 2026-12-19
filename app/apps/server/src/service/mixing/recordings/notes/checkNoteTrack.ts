import { MixingInputError } from '../../console/mixingErrors'
import type { Recording } from '../types'

/** Refuses a track the recording doesn't have. */
export function checkNoteTrack(
  recording: Recording,
  track: number | null,
): void {
  if (track !== null && !recording.tracks.some((t) => t.index === track)) {
    throw new MixingInputError(`"${recording.name}" has no track ${track}.`)
  }
}
