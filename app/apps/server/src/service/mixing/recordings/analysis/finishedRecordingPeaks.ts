import { getRecordingAnalysis } from './getRecordingAnalysis'
import { runAnalysis } from './runAnalysis'
import { trackFiles } from './trackFiles'
import type { Peaks } from './types'
import { upsertRecordingAnalysis } from './upsertRecordingAnalysis'
import { saveInBackground } from '../../../../db/writeTurns'
import { mixingLogger } from '../../logger'
import { emitMixingEvent } from '../../mixingEvents'
import type { Recording } from '../types'

/** The peaks any finished recording is read at, at least; fewer are taken from them. */
export const PEAK_BINS = 2000

/** A long one gets a peak for each half second, so its waveform still shows words when zoomed in, up to two hours' worth. */
const PEAK_MS = 500
const MAX_BINS = 14_400

const binsOf = ({ durationMs }: Recording) =>
  Math.min(MAX_BINS, Math.max(PEAK_BINS, Math.ceil(durationMs / PEAK_MS)))

const keyOf = (recording: Recording) => `peaks:${binsOf(recording)}`

/** How often a read under way is told of: a short take's tracks come all at once. */
const TELL_MS = 300

/** A recording's read, under way or ended without being kept (it failed, a file is missing). */
export interface PeaksRead {
  /** The tracks read so far. */
  peaks: Peaks
  /** All of them; rejects with why they couldn't be read. */
  done: Promise<Peaks>
  /** When it ended; null while it runs. */
  endedAt: number | null
  error: string | null
}

const reads = new Map<string, PeaksRead>()

/** Whether every track's file could be read: one without peaks is missing or damaged, and may be back later. */
const isWhole = (peaks: Peaks) => Object.values(peaks).every((p) => p.length)

/** The peaks kept for a recording; null while they aren't read, or when a file couldn't be. */
export function keptPeaks(recording: Recording): Peaks | null {
  const kept = getRecordingAnalysis<Peaks>(recording.id, keyOf(recording))
  return kept && isWhole(kept) ? kept : null
}

/** The recording's read under way, or the last one that ended without being kept. */
export const lastPeaksRead = (recordingId: string) => reads.get(recordingId)

/** Its sound changed: what the last read said of it no longer counts. */
export const forgetPeaksRead = (recordingId: string) =>
  reads.delete(recordingId)

/**
 * Reads a finished recording's tracks as peaks (binsOf), from the audio, once, and keeps them with its analyses
 * (deleted with it) unless a file couldn't be read. Callers asking meanwhile share that one read, and the pages are
 * told as its tracks come (`waveform`).
 */
export function readPeaks(recording: Recording): PeaksRead {
  const { id } = recording
  const running = reads.get(id)
  if (running && running.endedAt === null) return running
  const tell = () => emitMixingEvent({ type: 'waveform', targets: [id] })
  let toldAt = Date.now()
  const run = async () => {
    try {
      const all = await runAnalysis(
        {
          kind: 'peaks',
          tracks: trackFiles(recording),
          bins: binsOf(recording),
        },
        undefined,
        (track) => {
          read.peaks[track.index] = track.peaks
          if (Date.now() - toldAt < TELL_MS) return
          toldAt = Date.now()
          tell()
        },
      )
      if (isWhole(all)) {
        await saveInBackground(() =>
          upsertRecordingAnalysis(id, keyOf(recording), all),
        )
        reads.delete(id)
      }
      return all
    } catch (error) {
      read.error = (error as Error).message
      mixingLogger.error("A recording's waveform can't be read", {
        id,
        error: String(error),
      })
      throw error
    } finally {
      read.endedAt = Date.now()
      tell()
    }
  }
  const read: PeaksRead = {
    peaks: {},
    done: Promise.resolve({}),
    endedAt: null,
    error: null,
  }
  reads.set(id, read)
  read.done = run()
  return read
}

/** A finished recording's peaks: those kept, else read now. */
export async function finishedRecordingPeaks(
  recording: Recording,
): Promise<Peaks> {
  return keptPeaks(recording) ?? readPeaks(recording).done
}
