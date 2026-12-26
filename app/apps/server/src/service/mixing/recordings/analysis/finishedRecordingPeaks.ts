import { getRecordingAnalysis } from './getRecordingAnalysis'
import { runAnalysis } from './runAnalysis'
import { trackFiles } from './trackFiles'
import { upsertRecordingAnalysis } from './upsertRecordingAnalysis'
import { saveInBackground } from '../../../../db/writeTurns'
import type { Recording } from '../types'

/** The peaks a finished recording's waveform is read at once; fewer are taken from them. */
export const PEAK_BINS = 2000

type Peaks = Record<number, number[]>

const reading = new Map<string, Promise<Peaks>>()

/**
 * A finished recording's tracks as PEAK_BINS peaks each, read from the audio once and kept with its analyses (deleted
 * with it); callers asking while it is read share that one read, which runs to the end so the next ask finds it kept.
 */
export function finishedRecordingPeaks(recording: Recording): Promise<Peaks> {
  const key = `peaks:${PEAK_BINS}`
  const cached = getRecordingAnalysis<Peaks>(recording.id, key)
  if (cached) return Promise.resolve(cached)
  const running = reading.get(recording.id)
  if (running) return running
  const read = runAnalysis({
    kind: 'peaks',
    tracks: trackFiles(recording),
    bins: PEAK_BINS,
  })
    .then(async (peaks) => {
      await saveInBackground(() =>
        upsertRecordingAnalysis(recording.id, key, peaks),
      )
      return peaks
    })
    .finally(() => reading.delete(recording.id))
  reading.set(recording.id, read)
  return read
}
