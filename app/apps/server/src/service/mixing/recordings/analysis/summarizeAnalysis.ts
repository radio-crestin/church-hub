import { sectionsLine } from './sectionsLine'
import type { RecordingAnalysis, TrackReport } from './types'

/** "1, 3-5, 9": numbers in runs. */
function compactList(numbers: number[]): string {
  const runs: string[] = []
  let start = numbers[0]
  for (let i = 1; i <= numbers.length; i++) {
    const n = numbers[i]
    const prev = numbers[i - 1] as number
    if (n === prev + 1) continue
    runs.push(start === prev ? String(prev) : `${start}-${prev}`)
    start = n
  }
  return runs.join(', ')
}

/** The main points of an analysis, in words. */
export function summarizeAnalysis(
  tracks: TrackReport[],
  silent: number[],
  sections: RecordingAnalysis['sections'],
  more: number,
  word: string,
): string[] {
  const lines: string[] = []
  const playing = tracks.filter((t) => t.findings[0] !== 'silent')
  const quiet = silent.length
    ? `; ${silent.length === 1 ? 'track' : 'tracks'} ${compactList(silent)} ${silent.length === 1 ? 'is' : 'are'} silent`
    : ''
  lines.push(
    `${playing.length} of ${tracks.length} tracks have signal${quiet}.`,
  )
  for (const t of playing) {
    if (t.findings.length) {
      lines.push(`Track ${t.index} ${t.name}: ${t.findings.join('; ')}.`)
    }
  }
  if (playing.length && playing.every((t) => t.findings.length === 0)) {
    lines.push('Levels look healthy: no clipping, nothing too quiet.')
  }
  if (sections.length) lines.push(sectionsLine(sections, more, word))
  return lines
}
