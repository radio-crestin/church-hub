import type { RecordingPlan, RecordingProposal } from './types'

/** Suggestions the user hasn't decided on for this console (or must decide again). */
export function undecided(plan: RecordingPlan): RecordingProposal[] {
  return plan.proposals.filter((p) => !p.decided)
}
