import type { Draft } from './draft'
import { setupText } from './setupText'

/** One warning for the processing the starting points replace, one for the narrow cuts kept. */
export function processingWarnings(draft: Draft): void {
  const { replaced, cuts } = draft.processing
  if (replaced.length)
    draft.warnings.push(setupText('processingReplaced', { strips: replaced }))
  if (cuts.length) draft.warnings.push(setupText('cutsKept', { cuts }))
}
