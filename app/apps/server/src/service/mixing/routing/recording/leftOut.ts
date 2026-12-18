import { planTracks } from './planTracks'
import type { RecordingPlan } from './types'

/** The channels (or sockets) wanted that no track records once the `approved` suggestions are made. */
export function leftOut(
  plan: RecordingPlan,
  approved: ReadonlySet<string>,
): number[] {
  const covered = new Set(planTracks(plan, approved).flatMap((t) => t.covers))
  return plan.wanted.filter((i) => !covered.has(i))
}
