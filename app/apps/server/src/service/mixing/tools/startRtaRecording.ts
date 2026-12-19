import { connectedSession } from '../console/consoleConnection'
import { startAnalysisRecording } from '../meters/analysisRecorder'

/**
 * Records the analyser (pointed at `source`, a strip path, where the console
 * allows) and the strips' levels every `intervalMs` (20-5000, default 100)
 * for at most `maxDurationSeconds` (1-3600), for a spectrogram later.
 * AI Mixing: osc_start_rta_recording.
 */
export async function startRtaRecording(
  options: {
    intervalMs?: number
    maxDurationSeconds?: number
    source?: string | null
  } = {},
): Promise<{ id: string; intervalMs: number; source: string | null }> {
  connectedSession()
  const { id, intervalMs, source } = await startAnalysisRecording(options)
  return { id, intervalMs, source }
}
