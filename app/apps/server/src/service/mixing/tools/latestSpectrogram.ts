import { MixingInputError } from '../console/mixingErrors'
import { latestAnalysisRecording } from '../meters/analysisRecorder'
import { analysisRecordingById } from '../meters/analysisStore/analysisRecordingById'
import {
  type SpectrogramImage,
  spectrogramImage,
} from '../meters/spectrogram/spectrogramImage'

export type SpectrogramOptions = Parameters<typeof spectrogramImage>[1]

/**
 * An analyser recording (the latest, or `recordingId`) as a greyscale PNG an
 * agent can look at, and what it shows: the spectrogram (`frequency`, the
 * default) or the strips' levels over time (`strips`); white is loud, black
 * is silence. Throws when there is no recording yet.
 * AI Mixing: osc_generate_spectrogram_png.
 */
export function latestSpectrogram(
  options?: SpectrogramOptions,
  recordingId?: string,
): SpectrogramImage {
  const recording = recordingId
    ? analysisRecordingById(recordingId)
    : latestAnalysisRecording()
  if (!recording || recording.frames.length === 0) {
    throw new MixingInputError('No recording with frames yet: start one first')
  }
  return spectrogramImage(recording, options)
}
