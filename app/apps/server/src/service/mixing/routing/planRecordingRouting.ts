import { readRouting } from './readRouting'
import { planWingRecordingRouting } from './recording/planWingRecordingRouting'
import { planX32RecordingRouting } from './recording/planX32RecordingRouting'
import { planXairRecordingRouting } from './recording/planXairRecordingRouting'
import type {
  RecordingRoutingOptions,
  RecordingRoutingPlan,
} from './recording/recordingRoutingTypes'
import type { RoutingKind, RoutingSnapshot } from './types'
import { currentConsole } from '../recordings/currentConsole'

export type { RecordingRoutingOptions, RecordingRoutingPlan }

const PLANS: Record<
  RoutingKind,
  (
    before: RoutingSnapshot,
    consoleId: string,
    options: RecordingRoutingOptions,
  ) => RecordingRoutingPlan
> = {
  x32: planX32RecordingRouting,
  xair: planXairRecordingRouting,
  wing: planWingRecordingRouting,
}

/**
 * Plans a recording's USB routing on the connected console, read from the console (what the recording saves and
 * restores): which tracks it records, what to change first and what is left out, deciding the approvals and
 * remembering them as `routing` says. Writes nothing to the console.
 */
export async function planRecordingRouting(
  options: RecordingRoutingOptions,
): Promise<RecordingRoutingPlan> {
  const { session, key } = currentConsole()
  const before = await readRouting(session)
  return PLANS[before.kind](before, key, options)
}
