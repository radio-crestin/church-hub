import { getRecordingPrefs } from './getRecordingPrefs'
import { planRecording } from './planRecording'
import type { PlanOptions, RecordingPlan } from './types'
import { xairRecordingNames } from './xairRecordingNames'
import { heldNotes } from '../heldNotes'
import { reservedAddresses } from '../reservedAddresses'
import type { RoutingSnapshot } from '../types'

/**
 * The X Air recording plan for a console, with the choice remembered for it and the channel names in the snapshot.
 * USB sends another holder keeps (a Host FX slot, a monitor, the solo loop) stay as they are, said in a note.
 */
export function planXairRecording(
  snapshot: RoutingSnapshot,
  consoleId: string,
  options: Pick<PlanOptions, 'carried' | 'carriedWhy' | 'chosen' | 'source'>,
): RecordingPlan {
  const reserved = reservedAddresses(consoleId, snapshot)
  const planned = (held: ReadonlySet<string>) =>
    planRecording(snapshot, {
      ...options,
      prefs: getRecordingPrefs(consoleId),
      reserved: held,
      names: xairRecordingNames(snapshot),
    })
  const plan = planned(new Set(reserved.keys()))
  if (reserved.size === 0) return plan
  const wanted = planned(new Set()).proposals.flatMap((p) =>
    p.changes.map((c) => c.address),
  )
  return { ...plan, notes: [...plan.notes, ...heldNotes(wanted, reserved)] }
}
