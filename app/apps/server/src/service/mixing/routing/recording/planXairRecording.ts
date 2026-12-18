import { getRecordingPrefs } from './getRecordingPrefs'
import { planRecording } from './planRecording'
import type { PlanOptions, RecordingPlan } from './types'
import { xairRecordingNames } from './xairRecordingNames'
import { RESERVED_ADDRESSES } from '../reservedAddresses'
import type { RoutingSnapshot } from '../types'

/** The X Air recording plan for a console, with the choice remembered for it and the channel names in the snapshot. */
export function planXairRecording(
  snapshot: RoutingSnapshot,
  consoleId: string,
  options: Pick<PlanOptions, 'carried' | 'carriedWhy' | 'chosen' | 'source'>,
): RecordingPlan {
  return planRecording(snapshot, {
    ...options,
    prefs: getRecordingPrefs(consoleId),
    reserved: RESERVED_ADDRESSES,
    names: xairRecordingNames(snapshot),
  })
}
