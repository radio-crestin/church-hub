import { MixingInputError } from '../console/mixingErrors'
import { latestAnalysisRecording } from '../meters/analysisRecorder'
import { spectrogramText } from '../meters/spectrogram/spectrogramText'

/**
 * The latest analyser recording in words: each strip's average, peak, lowest
 * and clipped moments, a text heat map over time, and the analyser per
 * octave; at most `maxColumns` moments across (default 60).
 * AI Mixing: osc_generate_spectrogram.
 */
export function describeRecording(maxColumns = 60): string {
  const recording = latestAnalysisRecording()
  if (!recording) {
    throw new MixingInputError('No recording yet: start one first')
  }
  return spectrogramText(recording, maxColumns)
}
