import { MixingInputError } from '../console/mixingErrors'
import { latestAnalysisRecording } from '../meters/analysisRecorder'
import {
  type SpectrogramImage,
  spectrogramImage,
} from '../meters/spectrogram/spectrogramImage'

/** An MCP tool result: the image, then what it shows as JSON. */
export interface ImageToolResult {
  content: [
    { type: 'image'; data: string; mimeType: 'image/png' },
    { type: 'text'; text: string },
  ]
}

export type SpectrogramOptions = Parameters<typeof spectrogramImage>[1]

/** The latest recording's spectrogram as a PNG and what it shows; throws when there is none. */
export function latestSpectrogram(
  options?: SpectrogramOptions,
): SpectrogramImage {
  const recording = latestAnalysisRecording()
  if (!recording || recording.frames.length === 0) {
    throw new MixingInputError('No recording with frames yet: start one first')
  }
  return spectrogramImage(recording, options)
}

/**
 * The latest analyser recording as a greyscale image an agent can look at:
 * the spectrogram (`frequency`, the default) or the strips' levels over time
 * (`strips`); white is loud, black is silence. Returned the way an MCP tool
 * answers. AI Mixing: osc_generate_spectrogram_png.
 */
export function getSpectrogramImage(
  options?: SpectrogramOptions,
): ImageToolResult {
  const { png, ...info } = latestSpectrogram(options)
  const rows = info.rows.length
  return {
    content: [
      { type: 'image', data: png.toString('base64'), mimeType: 'image/png' },
      {
        type: 'text',
        text: JSON.stringify({
          ...info,
          rows: `${rows} rows, top to bottom: ${info.rows[0] ?? ''} to ${info.rows[rows - 1] ?? ''}${info.kind === 'frequency' ? ' Hz' : ''}`,
          shading:
            'luminance only: white is 0 dBFS, black is -80 dB or quieter',
        }),
      },
    ],
  }
}
