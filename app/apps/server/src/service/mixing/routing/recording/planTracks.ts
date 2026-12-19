import type { PlannedTrack, RecordingPlan } from './types'

/** The tracks once the `approved` suggestions are made: a send's track as the change leaves it, placed inputs added, in USB order. */
export function planTracks(
  plan: RecordingPlan,
  approved: ReadonlySet<string>,
): PlannedTrack[] {
  const made = plan.proposals.filter((p) => approved.has(p.id))
  const changed = new Map(made.map((p) => [p.usb, p.track]))
  const tracks = plan.tracks.map((t) => changed.get(t.usb) ?? t)
  const added = made.filter((p) => p.kind === 'add').map((p) => p.track)
  return [...tracks, ...added].sort((a, b) => a.usb - b.usb)
}
