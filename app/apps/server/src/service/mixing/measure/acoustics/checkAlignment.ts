import { alignmentDoubts } from './alignmentDoubts'
import type { AnalysisResults } from './types'
import { rawText } from '../../planText/rawText'
import type { Said } from '../said'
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
): Said[] {
  const doubts = alignmentDoubts(results, captures)
  if (doubts.length === 0 || !results.alignment) return doubts
  results.alignment.reliable = false
  const earlier = results.alignment.unreliableBecause ?? []
  results.alignment.unreliableBecause = [
    ...earlier,
    ...doubts.map((d) => d.text),
  ]
  results.alignment.unreliableTexts = [
    ...(results.alignment.unreliableTexts ?? earlier.map(rawText)),
    ...doubts.map((d) => d.said),
  ]
  results.problems ??= []
  results.problems.push({
    severity: 'medium',
    kind: 'timing',
    message: `The delays between speakers are not reliable: ${doubts.map((d) => d.text).join('; ')}. Measure again with more repeats or a longer sweep (then louder), and check the mic position, before aligning.`,
  })
  return doubts
}
