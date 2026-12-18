import type { BeforeAfterRow, RecordingPlan } from './types'

/** One row per recorded USB channel: now, after the `approved` suggestions, and its track. Content changes first. */
export function beforeAfter(
  plan: RecordingPlan,
  approved: ReadonlySet<string>,
): BeforeAfterRow[] {
  const rows = plan.sends.map((send): BeforeAfterRow => {
    const made = plan.proposals.filter(
      (p) => p.usb === send.usb && approved.has(p.id),
    )
    const last = made.at(-1)
    return {
      usb: send.usb,
      now: send.now,
      after: last?.after ?? send.now,
      track: last?.track.name ?? send.track ?? null,
      changes: made.map((p) => p.id),
      changesContent: made.some((p) => p.changesContent),
    }
  })
  return rows.sort(
    (a, b) =>
      Number(b.changesContent) - Number(a.changesContent) || a.usb - b.usb,
  )
}
