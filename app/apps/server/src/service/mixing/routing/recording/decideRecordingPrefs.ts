import { getRecordingPrefs } from './getRecordingPrefs'
import type { RecordingPrefs, RoutingApproval } from './types'
import { upsertRecordingPrefs } from './upsertRecordingPrefs'

/**
 * Saves a choice: `approved` (with what each changes) and `declined` ids replace what was decided about them; the
 * other decisions stay. Approving again the same change keeps when it was first approved.
 */
export function decideRecordingPrefs(
  consoleId: string,
  approved: Omit<RoutingApproval, 'approvedAt'>[],
  declined: string[],
): RecordingPrefs {
  const was = getRecordingPrefs(consoleId)
  const touched = new Set([...approved.map((a) => a.id), ...declined])
  const now = new Date().toISOString()
  const fresh = approved.map((a): RoutingApproval => {
    const old = was?.approved.find(
      (o) =>
        o.id === a.id &&
        o.before === a.before &&
        o.after === a.after &&
        o.patchHash === a.patchHash,
    )
    return { ...a, approvedAt: old?.approvedAt ?? now }
  })
  const prefs: RecordingPrefs = {
    approved: [
      ...(was?.approved ?? []).filter((a) => !touched.has(a.id)),
      ...fresh,
    ].sort((a, b) => a.id.localeCompare(b.id)),
    declined: [
      ...new Set([
        ...(was?.declined ?? []).filter((id) => !touched.has(id)),
        ...declined,
      ]),
    ].sort(),
    decidedAt: now,
  }
  upsertRecordingPrefs(consoleId, prefs)
  return prefs
}
