import { alignmentDoubts } from './alignmentDoubts'
import type { AnalysisResults } from './types'
import type { CaptureRecord } from '../store/types'

/**
 * The analysis trusts any synchronized capture's arrival; a noisy capture, an
 * unclear direct sound or an arrival the room model rules out make the
 * delays a guess. Then the alignment is marked unreliable in `results`, with
 * the reasons and a problem for the summary: the delays stay to look at, and
 * measure_apply_corrections leaves them off. Returns the reasons.
 */
export function checkAlignment(
  results: AnalysisResults,
  captures: CaptureRecord[],
): string[] {
  const doubts = alignmentDoubts(results, captures)
  if (doubts.length === 0 || !results.alignment) return doubts
  results.alignment.reliable = false
  results.alignment.unreliableBecause = [
    ...(results.alignment.unreliableBecause ?? []),
    ...doubts,
  ]
  results.problems ??= []
  results.problems.push({
    severity: 'medium',
    kind: 'timing',
    message: `The delays between speakers are not reliable: ${doubts.join('; ')}. Measure again with more repeats or a longer sweep (then louder), and check the mic position, before aligning.`,
  })
  return doubts
}
