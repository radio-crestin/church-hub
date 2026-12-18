import type { RecordingPlan } from './types'

/** The suggestions that apply now: the ones approved before, and with `defaults` the undecided recommended ones. */
export function approvedIds(
  plan: RecordingPlan,
  defaults: boolean,
): Set<string> {
  return new Set(
    plan.proposals
      .filter(
        (p) =>
          p.decided === 'approved' || (defaults && !p.decided && p.recommended),
      )
      .map((p) => p.id),
  )
}
