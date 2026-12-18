import { timingDoubt } from './timingDoubt'
import { TIMING_THRESHOLDS } from './timingThresholds'
import type { AnalysisResults } from './types'
import { type Said, said } from '../said'
import type { CaptureRecord } from '../store/types'

/**
 * Why the delays between the aligned speakers can't be trusted (empty when
 * they can): a capture too noisy for its arrival, a direct sound the
 * analysis couldn't make out, or an arrival the room model rules out.
 */
export function alignmentDoubts(
  results: AnalysisResults,
  captures: CaptureRecord[],
): Said[] {
  const aligned = Object.keys(results.alignment?.delays ?? {})
  if (aligned.length < 2) return []
  return aligned.flatMap((id) => {
    const speaker = results.speakers[id]
    const name = speaker?.name ?? id
    const doubts: Said[] = []
    // A capture without its peak-to-noise (a sweep's recording) takes the one the analysis read from its IR.
    const noise = timingDoubt(
      name,
      captures
        .filter((c) => c.speakerId === id)
        .map((c) => ({
          ...c,
          irSnrDb: c.irSnrDb ?? speaker?.positions?.[c.micPositionId]?.irSnrDb,
        })),
    )
    if (noise) doubts.push(noise)
    const confidence = speaker?.polarity?.confidence
    if (
      typeof confidence === 'number' &&
      confidence < TIMING_THRESHOLDS.confidence
    ) {
      const shown = confidence.toFixed(2)
      doubts.push(
        said(
          `${name}'s direct sound is not clear (confidence ${shown})`,
          'alignment.unclearDirect',
          { name, confidence: Number(shown) },
        ),
      )
    }
    if (speaker?.problems?.some((p) => p.kind === 'distance-mismatch')) {
      doubts.push(
        said(
          `${name} arrives where the room model says it can't`,
          'alignment.impossibleArrival',
          { name },
        ),
      )
    }
    return doubts
  })
}
