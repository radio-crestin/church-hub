import { readRouting } from './readRouting'
import { planX32RecordingRouting } from './recording/planX32RecordingRouting'
import { planXairRecordingRouting } from './recording/planXairRecordingRouting'
import type {
  RecordingRoutingOptions,
  RecordingRoutingPlan,
} from './recording/recordingRoutingTypes'
import { currentConsole } from '../recordings/currentConsole'

export type { RecordingRoutingOptions, RecordingRoutingPlan }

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
  return before.kind === 'xair'
    ? planXairRecordingRouting(before, key, options)
    : planX32RecordingRouting(before, key, options)
}
