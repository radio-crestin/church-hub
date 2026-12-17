import { onMeterFrame, syncConsoleMeters } from './consoleMeters'
import { clearMeterWatch, setMeterWatch } from './meterWatches'
import { MixingInputError } from '../console/mixingErrors'

/** One moment of a recording: the analyser's bands and each strip's loudest level since the moment before. */
export interface AnalysisFrame {
  /** Milliseconds since the recording started. */
  t: number
  bins: number[]
  levels: Record<string, number>
}

/** The analyser and the meters over time, for a spectrogram or a heat map of the strips. */
export interface AnalysisRecording {
  id: string
  startedAt: number
  stoppedAt: number | null
  intervalMs: number
  /** The strip the analyser measured; null for the console's own choice. */
  source: string | null
  frames: AnalysisFrame[]
}

const WATCH_ID = 'recording'
/** An hour at 10 frames a second; older frames make way. */
const MAX_FRAMES = 36_000

let current: {
  recording: AnalysisRecording
  stop: () => void
  timeout: ReturnType<typeof setTimeout> | null
} | null = null
let latest: AnalysisRecording | null = null

/**
 * Starts recording the analyser (pointed at `source`, a strip path) and the
 * meters, one frame every `intervalMs`, for at most `maxDurationSeconds`.
 * AI Mixing: osc_start_rta_recording.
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
  if (!Number.isInteger(intervalMs) || intervalMs < 20 || intervalMs > 5000) {
    throw new MixingInputError('`intervalMs` is a whole number, 20 to 5000')
  }
  const seconds = maxDurationSeconds ?? 3600
  if (!(seconds >= 1 && seconds <= 3600)) {
    throw new MixingInputError('`maxDurationSeconds` is 1 to 3600')
  }
  if (current) stopAnalysisRecording()
  const startedAt = Date.now()
  const recording: AnalysisRecording = {
    id: `rec-${startedAt}`,
    startedAt,
    stoppedAt: null,
    intervalMs,
    source,
    frames: [],
  }
  let levels: Record<string, number> = {}
  let lastAt = -Infinity
  const stop = onMeterFrame((event) => {
    if (event.set === 'levels') {
      for (const [strip, level] of Object.entries(event.frame.levels)) {
        const db = Array.isArray(level) ? Math.max(...level) : level
        levels[strip] = Math.max(levels[strip] ?? -90, db)
      }
      return
    }
    const t = Date.now() - startedAt
    if (t - lastAt < intervalMs) return
    lastAt = t
    recording.frames.push({ t, bins: event.frame.bins, levels })
    if (recording.frames.length > MAX_FRAMES) recording.frames.shift()
    levels = {}
  })
  current = {
    recording,
    stop,
    timeout: setTimeout(() => stopAnalysisRecording(), seconds * 1000),
  }
  latest = recording
  setMeterWatch(WATCH_ID, ['levels', 'rta'], source)
  await syncConsoleMeters()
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
  return recording
}

/** The recording running now, or the last one made since the server started. */
export function latestAnalysisRecording(): AnalysisRecording | null {
  return latest
}
