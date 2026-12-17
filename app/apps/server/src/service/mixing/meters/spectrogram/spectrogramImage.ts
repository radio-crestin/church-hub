import { getRtaFrequencies } from '@church-hub/mixer-osc'

import { downsampleColumns } from './downsampleColumns'
import { renderGreyMap } from './renderGreyMap'
import { MixingInputError } from '../../console/mixingErrors'
import {
  type AnalysisRecording,
  frameBins,
  frameLevel,
} from '../analysisRecorder'

export interface SpectrogramImage {
  png: Buffer
  width: number
  height: number
  /** `frequency`: the analyser's bands over time (top row the highest); `strips`: each strip's level over time. */
  kind: 'frequency' | 'strips'
  /** What each row is, top to bottom: a band's frequency in Hz, or a strip path. */
  rows: Array<number | string>
  durationMs: number
  columns: number
}

/** A strip counts in a heat map when it rose above this level. */
const SIGNAL_DB = -60

/** The biggest image drawn (about 4 megapixels): it is drawn on the server's one thread, so it never holds the meters and the console up for long. */
const MAX_PIXELS = 4_000_000

/** The strips that carried signal (their place in the recording's `strips`), loudest first. */
function stripsWithSignal(recording: AnalysisRecording): number[] {
  return recording.strips
    .map((_, index) => ({
      index,
      peak: recording.frames.reduce(
        (peak, frame) => Math.max(peak, frameLevel(frame, index)),
        -90,
      ),
    }))
    .filter(({ peak }) => peak > SIGNAL_DB)
    .sort((a, b) => b.peak - a.peak)
    .map(({ index }) => index)
}

/**
 * A recording as a greyscale PNG an agent can look at: the analyser's
 * spectrogram, or a heat map of the strips' levels. Luminance only: white is
 * loud, black is silence. AI Mixing: osc_generate_spectrogram_png.
 */
export function spectrogramImage(
  recording: AnalysisRecording,
  {
    kind = 'frequency',
    maxColumns = 300,
    cellWidth = 5,
    cellHeight = 12,
  }: {
    kind?: SpectrogramImage['kind']
    maxColumns?: number
    cellWidth?: number
    cellHeight?: number
  } = {},
): SpectrogramImage {
  const { frames } = recording
  const durationMs = frames.at(-1)?.t ?? 0
  let rows: Array<number | string>
  let columns: number[][]
  if (kind === 'frequency') {
    const bins = frames[0]?.bins.length ?? 0
    rows = getRtaFrequencies(bins).reverse()
    columns = frames.map((frame) => frameBins(frame).reverse())
  } else {
    const strips = stripsWithSignal(recording)
    rows = strips.map((index) => recording.strips[index]!)
    columns = frames.map((frame) =>
      strips.map((index) => frameLevel(frame, index)),
    )
  }
  const shown = downsampleColumns(columns, maxColumns)
  const pixels = shown.length * cellWidth * rows.length * cellHeight
  if (pixels > MAX_PIXELS) {
    throw new MixingInputError(
      `That image would be ${Math.round(pixels / 1e6)} megapixels; at most 4: ask for fewer columns or smaller cells`,
    )
  }
  return {
    ...renderGreyMap(shown, cellWidth, cellHeight),
    kind,
    rows,
    durationMs,
    columns: shown.length,
  }
}
