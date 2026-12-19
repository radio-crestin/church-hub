import { writeFileSync } from 'node:fs'
import { join } from 'node:path'

import { captureDir } from '../mixAnalysis/capturePaths'
import type { Capture, CaptureTrack } from '../mixAnalysis/types'
import { getRecording } from '../recordings/getRecording'

/** A channel taken at two points (pre and post) needs the point in its name, or the two read as one. */
function trackName(track: CaptureTrack, capture: Capture): string {
  const twice =
    track.channel !== undefined &&
    capture.tracks.filter((t) => t.channel === track.channel).length > 1
  return twice ? `${track.label} [${track.point}]` : track.label
}

/**
 * Writes a capture as mixcheck reads a recording (recording_files' shape) to
 * `mixcheck-source.json` in its folder, and returns the file. A capture of a
 * running recording keeps that recording's id, so mixcheck also reads the
 * console's settings from its mixer timeline; one of the USB sends has none.
 */
export function captureSource(capture: Capture): string {
  const recording = capture.recordingId
    ? getRecording(capture.recordingId)
    : null
  const dir = captureDir(capture.id)
  const file = join(dir, 'mixcheck-source.json')
  const source = {
    id: recording?.id ?? capture.id,
    name: recording ? `${recording.name} (capture)` : `Capture ${capture.id}`,
    dir,
    capture: !recording,
    sampleRate: capture.sampleRate,
    durationMs: Math.round((capture.startS + capture.durationS) * 1000),
    mixerType: recording?.routing.before?.kind ?? null,
    tracks: capture.tracks.map((t) => ({
      index: t.usb,
      channel: t.channel ?? 0,
      name: trackName(t, capture),
      input: t.label,
      file: t.path,
      ...(t.tap && { tap: t.tap.replace('+M', '') }),
    })),
  }
  writeFileSync(file, JSON.stringify(source, null, 2))
  return file
}
