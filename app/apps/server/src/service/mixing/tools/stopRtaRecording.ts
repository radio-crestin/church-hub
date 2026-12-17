import { getRtaFrequencies } from '@church-hub/mixer-osc'

import { stopAnalysisRecording } from '../meters/analysisRecorder'

/** Stops the analyser recording and says what it holds; null when none runs. AI Mixing: osc_stop_rta_recording. */
export function stopRtaRecording(): {
  id: string
  durationMs: number
  sampleCount: number
  frequencies: number[]
} | null {
  const recording = stopAnalysisRecording()
  if (!recording) return null
  const bins = recording.frames[0]?.bins.length ?? 0
  return {
    id: recording.id,
    durationMs: (recording.stoppedAt ?? Date.now()) - recording.startedAt,
    sampleCount: recording.frames.length,
    frequencies: getRtaFrequencies(bins).map(Math.round),
  }
}
