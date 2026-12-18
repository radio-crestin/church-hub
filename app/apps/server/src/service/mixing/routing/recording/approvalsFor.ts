import type { RecordingPlan, RecordingProposal } from './types'

/** What saving `ids` as approved stores: each with what it changes, and the patch. */
export function approvalsFor(
  plan: RecordingPlan,
  ids: Iterable<string>,
): RecordingProposal['approval'][] {
  const wanted = new Set(ids)
  return plan.proposals.filter((p) => wanted.has(p.id)).map((p) => p.approval)
}
