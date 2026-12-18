import type { TrackFile } from './types'
import { trackPath } from '../recordingPaths'
import type { Recording } from '../types'

/** A recording's tracks as the worker reads them: number and WAV path. */
export function trackFiles(recording: Recording): TrackFile[] {
  return recording.tracks.map((track) => ({
    index: track.index,
    path: trackPath(recording, track),
  }))
}
