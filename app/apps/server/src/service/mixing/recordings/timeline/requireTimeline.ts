import { getTimeline } from './getTimeline'
import type { StoredTimeline, TimelineState } from './types'
import { MixingInputError } from '../../console/mixingErrors'
import { getRecording } from '../getRecording'

/** A recording's timeline with its start state; MixingInputError when there is no such recording or no state. */
export function requireTimeline(
  recordingId: string,
): StoredTimeline & { state: TimelineState } {
  const recording = getRecording(recordingId)
  const timeline = getTimeline(recordingId)
  if (!timeline.state) {
    throw new MixingInputError(
      `"${recording.name}" has no mixer state (an import, or the console couldn't be read when it started).`,
    )
  }
  return { ...timeline, state: timeline.state }
}
