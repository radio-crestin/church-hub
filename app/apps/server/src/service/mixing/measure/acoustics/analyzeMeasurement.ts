import { acousticsRequest } from './acousticsRequest'
import { ACOUSTICS_TIMEOUT_MS } from './acousticsTimeouts'
import { analyzeRequest } from './analyzeRequest'
import { checkAlignment } from './checkAlignment'
import type { AnalysisResults, AnalyzeOptions } from './types'
import { unrecordedPathNote } from './unrecordedPathNote'
import { withoutCurves } from './withoutCurves'
import { MixingInputError } from '../../console/mixingErrors'
import { linkMeasurement } from '../../rooms/linkMeasurement'
import type { Room } from '../../rooms/types'
import { measurementDir } from '../store/measurementDir'
import { readMeasurementSession } from '../store/readMeasurementSession'
import { upsertMeasurementResults } from '../store/upsertMeasurementResults'

/**
 * Analyses a measurement's captures (acoustics.analyze writes results.json
 * into its folder), marks a doubtful alignment unreliable there, and links
 * the measurement to the room's history. Returns the link and the results
 * without their curves.
 */
export async function analyzeMeasurement(
  room: Room,
  measurementId: string,
  title: string | undefined,
  options: AnalyzeOptions,
) {
  const session = readMeasurementSession(room.id, measurementId)
  if (!session?.captures.length) {
    throw new MixingInputError(
      `No captures in measurement "${measurementId}" of room "${room.id}": run measure_speakers first.`,
    )
  }
  const dir = measurementDir(room.id, measurementId)
  const results = await acousticsRequest<AnalysisResults>(
    'analyze',
    analyzeRequest(room, session, dir, options),
    ACOUSTICS_TIMEOUT_MS.analyze,
  )
  if (checkAlignment(results, session.captures).length > 0) {
    upsertMeasurementResults(room.id, measurementId, results)
  }
  const simulated = session.captures.some((c) => c.simulated)
  const measurement = linkMeasurement(room.id, {
    id: measurementId,
    title:
      title ??
      `${session.kind === 'verification' ? 'Verification' : 'Room measurement'}${simulated ? ' (simulated)' : ''}`,
    kind: session.kind,
    summary: typeof results.summary === 'string' ? results.summary : undefined,
    speakerIds: [...new Set(session.captures.map((c) => c.speakerId))],
    micPositionIds: [...new Set(session.captures.map((c) => c.micPositionId))],
  })
  const note = unrecordedPathNote(session.captures)
  return {
    measurement,
    results: withoutCurves(results),
    ...(note && { notes: [note] }),
  }
}
