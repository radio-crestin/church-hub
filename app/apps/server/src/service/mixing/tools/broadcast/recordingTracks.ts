import { MixingInputError } from '../../console/mixingErrors'
import type { Recording, RecordingTrack } from '../../recordings/types'

/** A recording's track by its number (the USB channel it recorded) or its name, as an index into `tracks`. */
export function trackIndex(
  recording: Recording,
  wanted: number | string,
): number {
  const index = recording.tracks.findIndex((track: RecordingTrack) =>
    typeof wanted === 'number'
      ? track.index === wanted
      : track.name.toLowerCase() === wanted.toLowerCase(),
  )
  if (index >= 0) return index
  const names = recording.tracks.map((t) => `${t.index} ${t.name}`).join(', ')
  throw new MixingInputError(
    `"${recording.name}" has no track ${wanted} (it has: ${names})`,
  )
}
