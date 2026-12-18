import { adviseAlignment } from './adviseAlignment'
import { planAlignment } from './planAlignment'
import { MAX_LAG_MS } from './types'
import { applyTracked } from '../../changes/applyTracked'
import { MixingInputError } from '../../console/mixingErrors'
import { englishText } from '../../planText/englishText'
import type { MixWriter } from '../../tools/types'
import { runAnalysisJob } from '../analysis/runAnalysisJob'
import { getRecording } from '../getRecording'
import { trackPath } from '../recordingPaths'

export interface AlignTracksInput {
  recordingId: string
  trackA: number
  trackB: number
  fromMs?: number
  toMs?: number
  maxLagMs?: number
  apply?: boolean
  userAgreed?: boolean
}

/** The window read when no end is given. */
const DEFAULT_WINDOW_MS = 5000

/**
 * Time and polarity between two tracks of one source, read in the analysis worker (a finished recording: allowed
 * during a service), with the console values that line them up. With `apply` and the user's agreement those are
 * written as one change set, undone like any other.
 */
export async function alignTracks(
  input: AlignTracksInput,
  writer: MixWriter,
  signal?: AbortSignal,
) {
  const recording = getRecording(input.recordingId)
  const track = (index: number) => {
    const found = recording.tracks.find((t) => t.index === index)
    if (!found)
      throw new MixingInputError(`The recording has no track ${index}`)
    return found
  }
  if (input.trackA === input.trackB)
    throw new MixingInputError('Give two different tracks')
  const [a, b] = [track(input.trackA), track(input.trackB)]
  const fromMs = input.fromMs ?? 0
  const toMs = input.toMs ?? fromMs + DEFAULT_WINDOW_MS
  if (toMs <= fromMs) throw new MixingInputError('toMs must be after fromMs')
  const result = await runAnalysisJob(
    {
      kind: 'align',
      pathA: trackPath(recording, a),
      pathB: trackPath(recording, b),
      fromMs,
      toMs,
      maxLagMs: input.maxLagMs ?? MAX_LAG_MS,
    },
    signal,
  )
  if ('refused' in result) throw new MixingInputError(result.refused)
  const plan = await planAlignment(recording, a, b, result)
  const found = {
    a: { track: a.index, name: a.name, channels: a.channels },
    b: { track: b.index, name: b.name, channels: b.channels },
    ...result,
    advice: adviseAlignment(result, a.name, b.name),
    plan,
  }
  if (!input.apply) return found
  if (!input.userAgreed) {
    throw new MixingInputError(
      'Show the user the plan first and get their agreement; then pass userAgreed: true',
    )
  }
  if (plan.changes.length === 0) {
    throw new MixingInputError(
      plan.manual[0]
        ? englishText(plan.manual[0])
        : 'Nothing to set: they already line up.',
    )
  }
  const applied = await applyTracked({
    ...writer,
    reason: writer.reason ?? `Lined up ${a.name} and ${b.name}`,
    changes: plan.changes.map(({ purpose: _, ...change }) => change),
  })
  return { ...found, applied }
}
