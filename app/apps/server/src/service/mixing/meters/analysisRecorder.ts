import { saveAnalysisRecording } from './analysisStore/saveAnalysisRecording'
import { onMeterFrame, rtaSourceNow, syncConsoleMeters } from './consoleMeters'
import { isMeterStrip } from './meterStrip'
import { clearMeterWatch, setMeterWatch } from './meterWatches'
import { MixingInputError } from '../console/mixingErrors'
import { mixingLogger } from '../logger'

/**
 * One moment of a recording, kept small (an hour is about 13 MB): the
 * analyser's bands and each strip's loudest level since the moment before,
 * both in tenths of a dB. Read them with frameBins and frameLevel.
 */
export interface AnalysisFrame {
  /** Milliseconds since the recording started. */
  t: number
  bins: Int16Array
  /** By the recording's `strips`; a strip that appeared later is missing from earlier frames. */
  levels: Int16Array
}

/** The analyser and the meters over time, for a spectrogram or a heat map of the strips. */
export interface AnalysisRecording {
  id: string
  startedAt: number
  stoppedAt: number | null
  intervalMs: number
  /** The strip the analyser measured; null for the console's own choice. */
  source: string | null
  /** The strips the frames' levels are of, in their order. */
  strips: string[]
  frames: AnalysisFrame[]
}

const WATCH_ID = 'recording'
/** An hour at 10 frames a second; older frames make way. */
const MAX_FRAMES = 36_000
const SILENCE = -900
const JITTER_MS = 10

const tenths = (db: number) => Math.round(Math.max(-90, db) * 10)

/** A frame's bands in dB. */
export function frameBins(frame: AnalysisFrame): number[] {
  return Array.from(frame.bins, (value) => value / 10)
}

/** A strip's level in dB in a frame, by its place in the recording's `strips`. */
export function frameLevel(frame: AnalysisFrame, strip: number): number {
  return (frame.levels[strip] ?? SILENCE) / 10
}

let current: {
  recording: AnalysisRecording
  stop: () => void
  timeout: ReturnType<typeof setTimeout> | null
} | null = null
let latest: AnalysisRecording | null = null

function checkOptions(
  intervalMs: number,
  seconds: number,
  source: unknown,
): void {
  if (!Number.isInteger(intervalMs) || intervalMs < 20 || intervalMs > 5000) {
    throw new MixingInputError('`intervalMs` is a whole number, 20 to 5000')
  }
  if (!(seconds >= 1 && seconds <= 3600)) {
    throw new MixingInputError('`maxDurationSeconds` is 1 to 3600')
  }
  if (source !== null && !isMeterStrip(source)) {
    throw new MixingInputError(
      '`source` is a strip of this mixer, like ch/01, or null',
    )
  }
}

/**
 * Starts recording the analyser (pointed at `source`, a strip path, for the
 * whole recording) and the meters, one frame every `intervalMs`, for at most
 * `maxDurationSeconds`. With a source, only frames of the strip the
 * analyser really measures are kept, and the recording names that strip
 * (null when the console can't be pointed); without one, it records what the
 * console measures. AI Mixing: osc_start_rta_recording.
 */
export async function startAnalysisRecording({
  intervalMs = 100,
  maxDurationSeconds,
  source = null,
}: {
  intervalMs?: number
  maxDurationSeconds?: number
  source?: string | null
}): Promise<AnalysisRecording> {
  const seconds = maxDurationSeconds ?? 3600
  checkOptions(intervalMs, seconds, source)
  if (current) stopAnalysisRecording()
  const startedAt = Date.now()
  const recording: AnalysisRecording = {
    id: `rec-${startedAt}`,
    startedAt,
    stoppedAt: null,
    intervalMs,
    source,
    strips: [],
    frames: [],
  }
  const stripIndex = new Map<string, number>()
  let levels = new Map<number, number>()
  let lastAt = -Infinity
  /** Until the analyser is pointed, frames of the strip it measured before are not this recording's. */
  let measuring = source === null
  const stop = onMeterFrame((event) => {
    if (event.set === 'levels') {
      for (const [strip, level] of Object.entries(event.frame.levels)) {
        const db = Array.isArray(level) ? Math.max(...level) : level
        let index = stripIndex.get(strip)
        if (index === undefined) {
          index = recording.strips.push(strip) - 1
          stripIndex.set(strip, index)
        }
        levels.set(index, Math.max(levels.get(index) ?? -90, db))
      }
      return
    }
    if (event.set !== 'rta' || !measuring) return
    if (source !== null && event.frame.source !== recording.source) return
    const t = Date.now() - startedAt
    // Frames come about every 50 ms, a few ms early or late: a little slack keeps every one an interval asks for.
    if (t - lastAt < intervalMs - JITTER_MS) return
    lastAt = t
    const held = new Int16Array(recording.strips.length).fill(SILENCE)
    for (const [index, db] of levels) held[index] = tenths(db)
    recording.frames.push({
      t,
      bins: Int16Array.from(event.frame.bins, tenths),
      levels: held,
    })
    if (recording.frames.length > MAX_FRAMES) recording.frames.shift()
    levels = new Map()
  })
  current = {
    recording,
    stop,
    timeout: setTimeout(() => stopAnalysisRecording(), seconds * 1000),
  }
  latest = recording
  setMeterWatch(WATCH_ID, ['levels', 'rta'], source, { pinned: true })
  await syncConsoleMeters()
  if (source !== null && current?.recording === recording) {
    recording.source = rtaSourceNow()
    measuring = true
  }
  return recording
}

/** Stops the recording; null when none runs. AI Mixing: osc_stop_rta_recording. */
export function stopAnalysisRecording(): AnalysisRecording | null {
  if (!current) return null
  const { recording, stop, timeout } = current
  current = null
  stop()
  if (timeout) clearTimeout(timeout)
  recording.stoppedAt = Date.now()
  clearMeterWatch(WATCH_ID)
  void syncConsoleMeters()
  saveAnalysisRecording(recording).catch((error) =>
    mixingLogger.error('Keeping the analyser recording failed', {
      id: recording.id,
      error: String(error),
    }),
  )
  return recording
}

/** The recording running now, or the last one made since the server started. */
export function latestAnalysisRecording(): AnalysisRecording | null {
  return latest
}
