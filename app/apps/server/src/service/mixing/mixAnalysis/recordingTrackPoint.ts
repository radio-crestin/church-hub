import { tapPoint } from './tapPoint'
import type { TapPoint } from './types'
import { trackTap } from '../recordings/analysis/trackTap'
import type { Recording, RecordingTrack } from '../recordings/types'

/**
 * Where on its channel a recording's track was taken, from the routing the recording saved: an X Air send's tap; an
 * X32's card carries the input sockets. An import, with no routing, doesn't say.
 */
export function recordingTrackPoint(
  recording: Recording,
  track: RecordingTrack,
): TapPoint {
  const routing = recording.routing.before
  if (!routing || track.channels.length === 0) return 'unknown'
  if (routing.kind !== 'xair') return 'socket'
  const tap = trackTap(recording, track.index)
  return tap ? tapPoint(tap) : 'unknown'
}
