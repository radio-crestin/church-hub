import { getRtaFrequencies } from '@church-hub/mixer-osc'

import { downsampleColumns } from './downsampleColumns'
import { renderGreyMap } from './renderGreyMap'
import type { AnalysisRecording } from '../analysisRecorder'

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

/** The strips that carried signal, loudest first. */
function stripsWithSignal(recording: AnalysisRecording): string[] {
  const peaks = new Map<string, number>()
  for (const frame of recording.frames) {
    for (const [strip, db] of Object.entries(frame.levels)) {
      peaks.set(strip, Math.max(peaks.get(strip) ?? -90, db))
    }
  }
  return [...peaks]
    .filter(([, peak]) => peak > SIGNAL_DB)
    .sort((a, b) => b[1] - a[1])
    .map(([strip]) => strip)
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
    columns = frames.map((frame) => [...frame.bins].reverse())
  } else {
    const strips = stripsWithSignal(recording)
    rows = strips
    columns = frames.map((frame) =>
      strips.map((strip) => frame.levels[strip] ?? -90),
    )
  }
  const shown = downsampleColumns(columns, maxColumns)
  return {
    ...renderGreyMap(shown, cellWidth, cellHeight),
    kind,
    rows,
    durationMs,
    columns: shown.length,
  }
}
