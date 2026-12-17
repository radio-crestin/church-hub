import { downsampleColumns } from './downsampleColumns'
import { type AnalysisRecording, frameLevel } from '../analysisRecorder'

const SHADES: Array<[number, string]> = [
  [-12, '█'],
  [-20, '▓'],
  [-30, '▒'],
  [-40, '░'],
  [-60, '·'],
]

const shade = (db: number) => SHADES.find(([floor]) => db >= floor)?.[1] ?? ' '

const OCTAVES = [31, 63, 125, 250, 500, 1000, 2000, 4000, 8000, 16000]

/**
 * A recording in words for an agent: each strip's average, peak, lowest and
 * clipped moments; a text heat map of the strips over time; and the
 * analyser's average level per octave. AI Mixing: osc_generate_spectrogram.
 */
export function spectrogramText(
  recording: AnalysisRecording,
  maxColumns = 60,
): string {
  const { frames } = recording
  if (frames.length === 0) return 'The recording has no frames yet.'
  const stats = recording.strips
    .map((strip, index) => {
      const values = frames.map((f) => frameLevel(f, index))
      return {
        strip,
        values,
        avg: values.reduce((sum, v) => sum + v, 0) / values.length,
        peak: values.reduce((a, b) => Math.max(a, b)),
        min: values.reduce((a, b) => Math.min(a, b)),
        clips: values.filter((v) => v >= -0.5).length,
      }
    })
    .filter((s) => s.peak > -60)
    .sort((a, b) => b.peak - a.peak)
  const lines = [
    `Recording ${recording.id}: ${frames.length} frames over ${(frames.at(-1)!.t / 1000).toFixed(1)} s, every ${recording.intervalMs} ms.`,
    '',
    'Strip        avg dB  peak dB  min dB  clipped',
    ...stats.map(
      (s) =>
        `${s.strip.padEnd(12)} ${s.avg.toFixed(1).padStart(6)}  ${s.peak.toFixed(1).padStart(7)}  ${s.min.toFixed(1).padStart(6)}  ${String(s.clips).padStart(7)}`,
    ),
    '',
    'Levels over time (█ ≥ -12, ▓ ≥ -20, ▒ ≥ -30, ░ ≥ -40, · ≥ -60 dB):',
    ...stats.map(
      (s) =>
        `${s.strip.padEnd(12)} ${downsampleColumns(
          s.values.map((v) => [v]),
          maxColumns,
        )
          .map(([v]) => shade(v!))
          .join('')}`,
    ),
  ]
  const bins = frames[0]!.bins.length
  if (bins > 0) {
    const top = 18660
    const average = (f: number) => {
      const index = Math.round(
        (Math.log(f / 20) / Math.log(top / 20)) * (bins - 1),
      )
      const at = Math.min(bins - 1, Math.max(0, index))
      const sum = frames.reduce((total, frame) => total + frame.bins[at]!, 0)
      return sum / 10 / frames.length
    }
    lines.push(
      '',
      `Analyser (${recording.source ?? "the console's RTA source"}), average dB per octave:`,
      OCTAVES.map(
        (f) => `${f >= 1000 ? `${f / 1000}k` : f}: ${average(f).toFixed(1)}`,
      ).join('  '),
    )
  }
  return lines.join('\n')
}
