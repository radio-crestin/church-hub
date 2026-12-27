import { keptPeaks, lastPeaksRead, readPeaks } from './finishedRecordingPeaks'
import { isFinished } from './isFinished'
import type { Peaks } from './types'
import { getRecording } from '../getRecording'

export interface RecordingWaveform {
  /** Each track read so far, by track number: 2000 peaks (0..1) or, over 17 minutes, two a second; none when its file is missing or damaged. */
  tracks: Peaks
  /** Still being read: the `waveform` event says when there is more. */
  reading: boolean
  /** Why it couldn't be read; asked again later, it is read again. */
  error: string | null
}

/** A read that wasn't kept answers the pages asking as it ends; after that, asking reads again. */
const ANSWERS_MS = 5000

/**
 * A finished recording's waveform as far as it is read, at once: a long service takes minutes to read, longer than a
 * request may wait, so it is read in the background and the pages are told as its tracks come.
 */
export function recordingWaveform(id: string): RecordingWaveform {
  const recording = getRecording(id)
  const kept = isFinished(recording) ? keptPeaks(recording) : {}
  if (kept) return { tracks: kept, reading: false, error: null }
  const last = lastPeaksRead(id)
  if (last?.endedAt && Date.now() - last.endedAt < ANSWERS_MS) {
    return { tracks: last.peaks, reading: false, error: last.error }
  }
  const read = readPeaks(recording)
  // Said by `error` once it ends.
  read.done.catch(() => {})
  return { tracks: read.peaks, reading: true, error: null }
}
