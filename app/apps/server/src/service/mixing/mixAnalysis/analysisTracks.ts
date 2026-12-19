import { getCapture } from './captures'
import { recordingTrackPoint } from './recordingTrackPoint'
import type { CaptureTrack } from './types'
import { MixingInputError } from '../console/mixingErrors'
import { getRecording } from '../recordings/getRecording'
import { trackPath } from '../recordings/recordingPaths'

export interface AnalysisSource {
  tracks: CaptureTrack[]
  /** The window the source holds (a capture's), else the whole files. */
  startS?: number
  durationS?: number
}

/** The tracks to analyse: a capture's (its window), or a recording's (finished, running or imported). */
export function analysisTracks(from: {
  captureId?: string
  recordingId?: string
}): AnalysisSource {
  if (from.captureId) {
    const capture = getCapture(from.captureId)
    return {
      tracks: capture.tracks,
      startS: capture.startS,
      durationS: capture.durationS,
    }
  }
  if (!from.recordingId) {
    throw new MixingInputError('Give captureId (audio_capture) or recordingId.')
  }
  const recording = getRecording(from.recordingId)
  return {
    tracks: recording.tracks.map((t) => ({
      track: t.index,
      usb: t.index,
      label: t.name,
      channel: t.channels[0],
      point: recordingTrackPoint(recording, t),
      path: trackPath(recording, t),
    })),
  }
}
