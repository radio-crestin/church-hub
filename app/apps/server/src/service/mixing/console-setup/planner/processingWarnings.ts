import type { Draft } from './draft'

/** One warning for the processing the starting points replace, one for the narrow cuts kept. */
export function processingWarnings(draft: Draft): void {
  const { replaced, cuts } = draft.processing
  if (replaced.length)
    draft.warnings.push(
      `The starting points replace the EQ or dynamics set on ${replaced.join(', ')}. Pass processing: "keep" or "fill-empty" to keep them.`,
    )
  if (cuts.length)
    draft.warnings.push(
      `Narrow EQ cuts kept on their bands: ${cuts.join('; ')}.`,
    )
}
