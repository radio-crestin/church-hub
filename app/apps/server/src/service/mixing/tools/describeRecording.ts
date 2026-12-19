import { MixingInputError } from '../console/mixingErrors'
import { latestAnalysisRecording } from '../meters/analysisRecorder'
import { analysisRecordingById } from '../meters/analysisStore/analysisRecordingById'
import { spectrogramText } from '../meters/spectrogram/spectrogramText'

/**
 * An analyser recording in words (the latest, or `recordingId`): each
 * strip's average, peak, lowest and clipped moments, a text heat map over
 * time, and the analyser per octave; at most `maxColumns` moments across
 * (default 60). AI Mixing: osc_generate_spectrogram.
 */
export function describeRecording(
  maxColumns = 60,
  recordingId?: string,
): string {
  const recording = recordingId
    ? analysisRecordingById(recordingId)
    : latestAnalysisRecording()
  if (!recording) {
    throw new MixingInputError('No recording yet: start one first')
  }
  return spectrogramText(recording, maxColumns)
}
