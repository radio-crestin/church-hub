import { getRecordingAnalysis } from './getRecordingAnalysis'
import { isFinished } from './isFinished'
import { runAnalysis } from './runAnalysis'
import { soundWord } from './soundWord'
import { summarizeAnalysis } from './summarizeAnalysis'
import { trackFiles } from './trackFiles'
import type { RecordingAnalysis, TrackReport } from './types'
import { upsertRecordingAnalysis } from './upsertRecordingAnalysis'
import { saveInBackground } from '../../../../db/writeTurns'
import { MixingConflictError } from '../../console/mixingErrors'
import { getRecording } from '../getRecording'

export interface AnalyzeOptions {
  fromMs?: number
  toMs?: number
  /** Only these tracks in the answer (all are analysed, for the sections). */
  tracks?: number[]
  /** Timeline steps. */
  points?: number
}

/**
 * A recording analysed: every track's levels, tone and findings, the sections with signal (the loudest marked) and
 * the mix's loudness over time. Read in a helper; a finished recording's answer is cached by what was asked, one in
 * progress is read again each time.
 */
export async function analyzeRecording(
  id: string,
  options: AnalyzeOptions = {},
  signal?: AbortSignal,
): Promise<RecordingAnalysis> {
  const recording = getRecording(id)
  if (recording.status === 'importing') {
    throw new MixingConflictError(`"${recording.name}" is still importing.`)
  }
  const fromMs = Math.max(0, Math.round(options.fromMs ?? 0))
  const toMs = options.toMs === undefined ? undefined : Math.round(options.toMs)
  const points = options.points ?? 60
  const finished = isFinished(recording)
  const key = `analysis:${fromMs}:${toMs ?? 'end'}:${points}`
  let analysis = finished
    ? getRecordingAnalysis<RecordingAnalysis>(id, key)
    : null
  if (!analysis) {
    const read = await runAnalysis(
      { kind: 'analyze', tracks: trackFiles(recording), fromMs, toMs, points },
      signal,
    )
    const tracks: TrackReport[] = read.tracks.map((t) => {
      const track = recording.tracks.find((r) => r.index === t.index)
      return {
        index: t.index,
        name: track?.name ?? `Track ${t.index}`,
        channel: track?.channel ?? t.index,
        ...(track?.link && { link: track.link }),
        levels: t.levels,
        ...(t.loudestSection && { loudestSection: t.loudestSection }),
        spectrum: t.spectrum,
        findings: t.findings,
      }
    })
    const silentTracks = tracks
      .filter((t) => t.findings[0] === 'silent')
      .map((t) => t.index)
    analysis = {
      recordingId: id,
      name: recording.name,
      fromMs,
      toMs: read.toMs,
      tracks,
      silentTracks,
      sections: read.sections,
      moreSections: read.moreSections,
      timeline: read.timeline,
      summary: summarizeAnalysis(
        tracks,
        silentTracks,
        read.sections,
        read.moreSections,
        soundWord(recording),
      ),
    }
    if (finished) {
      const made = analysis
      await saveInBackground(() => upsertRecordingAnalysis(id, key, made))
    }
  }
  const only = options.tracks
  if (!only?.length) return analysis
  return {
    ...analysis,
    tracks: analysis.tracks.filter((t) => only.includes(t.index)),
  }
}
